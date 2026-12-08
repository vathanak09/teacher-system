import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
  classifyAttachmentKind,
  extractDriveFolderIdFromInput,
} from '@/components/teacher-tracking/topicPrintModel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per file

const BLOCKED_EXTENSIONS = new Set([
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

function isAllowedAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'script.google.com') {
      return parsed.pathname.startsWith('/macros/s/');
    }
    if (host === 'script.googleusercontent.com') {
      return parsed.pathname.startsWith('/macros/');
    }
    return false;
  } catch {
    return false;
  }
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx).toLowerCase();
}

function inferMimeType(rawMime: string, fileName: string): string {
  const clean = String(rawMime || '').trim();
  if (clean && clean !== 'application/octet-stream') return clean;
  const ext = getFileExtension(fileName);
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.doc':
      return 'application/msword';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.xls':
      return 'application/vnd.ms-excel';
    case '.xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case '.ppt':
      return 'application/vnd.ms-powerpoint';
    case '.pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case '.txt':
      return 'text/plain';
    case '.csv':
      return 'text/csv';
    default:
      return 'application/octet-stream';
  }
}

async function callAppsScript(scriptUrl: string, payload: Record<string, unknown>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);
  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
        Accept: 'application/json,text/plain,*/*',
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      const lower = text.toLowerCase();
      if (
        lower.includes('<html') ||
        lower.includes('accounts.google.com') ||
        lower.includes('sign in')
      ) {
        throw new Error(
          'Google Apps Script តម្រូវឱ្យ Login! សូមពិនិត្យពេល Deploy ថាបានជ្រើស "Execute as: Me" និង "Who has access: Anyone"។'
        );
      }
      throw new Error(
        'Google Apps Script មិនបានបញ្ជូនទិន្នន័យ JSON ត្រឹមត្រូវត្រឡប់មកវិញទេ។ សូមពិនិត្យកូដ Script និង Web App URL ម្តងទៀត។'
      );
    }

    if (!res.ok || !parsed?.ok) {
      throw new Error(parsed?.error || `Apps Script error (${res.status})`);
    }

    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  return NextResponse.json({
    hasEnvConfig: Boolean(process.env.GOOGLE_DRIVE_TOPIC_SCRIPT_URL),
    defaultFolderId:
      process.env.GOOGLE_DRIVE_TOPIC_FOLDER_ID || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID,
  });
}

export async function POST(req: NextRequest) {
  try {
    const contentType = (req.headers.get('content-type') || '').toLowerCase();

    // 1. Ping / Test Connection Mode (JSON)
    if (contentType.includes('application/json')) {
      const body = await req.json();
      const scriptUrl = String(
        body?.scriptUrl || process.env.GOOGLE_DRIVE_TOPIC_SCRIPT_URL || ''
      ).trim();
      const secretToken = String(
        body?.secretToken || process.env.GOOGLE_DRIVE_TOPIC_SECRET || ''
      ).trim();
      const rawFolder = String(
        body?.folderId ||
          process.env.GOOGLE_DRIVE_TOPIC_FOLDER_ID ||
          DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID
      ).trim();
      const folderId =
        extractDriveFolderIdFromInput(rawFolder) || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID;

      if (!scriptUrl) {
        return NextResponse.json(
          { error: 'មិនទាន់បានកំណត់ Google Apps Script Web App URL នៅឡើយទេ!' },
          { status: 400 }
        );
      }
      if (!isAllowedAppsScriptUrl(scriptUrl)) {
        return NextResponse.json(
          {
            error:
              'URL ត្រូវតែជា Google Apps Script Web App (https://script.google.com/macros/s/.../exec) ប៉ុណ្ណោះ!',
          },
          { status: 400 }
        );
      }

      const result = await callAppsScript(scriptUrl, {
        action: 'ping',
        token: secretToken,
        folderId,
      });

      return NextResponse.json({
        ok: true,
        folderName: result.folderName || 'Topic Print Uploads',
        folderId: result.folderId || folderId,
      });
    }

    // 2. File Upload Mode (multipart/form-data)
    const formData = await req.formData();
    const file = formData.get('file');
    const scriptUrl = String(
      formData.get('scriptUrl') || process.env.GOOGLE_DRIVE_TOPIC_SCRIPT_URL || ''
    ).trim();
    const secretToken = String(
      formData.get('secretToken') || process.env.GOOGLE_DRIVE_TOPIC_SECRET || ''
    ).trim();
    const rawFolder = String(
      formData.get('folderId') ||
        process.env.GOOGLE_DRIVE_TOPIC_FOLDER_ID ||
        DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID
    ).trim();
    const folderId =
      extractDriveFolderIdFromInput(rawFolder) || DEFAULT_TOPIC_PRINT_DRIVE_FOLDER_ID;

    if (!scriptUrl) {
      return NextResponse.json(
        {
          error:
            'មិនទាន់បានភ្ជាប់ Google Drive Apps Script ទេ! សូម Admin ចុច "កំណត់ Google Drive" ដើម្បីភ្ជាប់ Folder ជាមុនសិន។',
        },
        { status: 400 }
      );
    }

    if (!isAllowedAppsScriptUrl(scriptUrl)) {
      return NextResponse.json(
        {
          error:
            'URL មិនត្រឹមត្រូវ! អនុញ្ញាតតែ Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec) ប៉ុណ្ណោះ។',
        },
        { status: 400 }
      );
    }

    if (!file || typeof (file as Blob).arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'មិនមានឯកសារសម្រាប់ Upload ទេ!' }, { status: 400 });
    }

    const blob = file as File;
    const originalName = String(
      formData.get('originalName') || blob.name || `topic_${Date.now()}`
    ).trim();
    const requestedFileName = String(formData.get('fileName') || originalName).trim();
    const safeFileName = requestedFileName.replace(/[\\/:*?"<>|\r\n]+/g, '_').trim();

    const ext = getFileExtension(safeFileName) || getFileExtension(originalName);
    if (ext && BLOCKED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `មិនអនុញ្ញាត Upload ឯកសារប្រភេទ ${ext} សម្រាប់សុវត្ថិភាព!` },
        { status: 400 }
      );
    }

    const buffer = await blob.arrayBuffer();
    if (buffer.byteLength === 0) {
      return NextResponse.json({ error: 'ឯកសារទទេ មិនអាច Upload បានទេ!' }, { status: 400 });
    }
    if (buffer.byteLength > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'ទំហំឯកសារធំជាង 20MB! សូមបង្រួមទំហំហ្វាល់មុន Upload។' },
        { status: 413 }
      );
    }

    const mimeType = inferMimeType(blob.type || '', safeFileName || originalName);
    const base64 = Buffer.from(buffer).toString('base64');

    const result = await callAppsScript(scriptUrl, {
      action: 'upload',
      token: secretToken,
      folderId,
      fileName: safeFileName || originalName,
      mimeType,
      base64,
    });

    if (!result?.fileId) {
      return NextResponse.json(
        { error: 'Apps Script មិនបានបញ្ជូន Google Drive File ID ត្រឡប់មកវិញទេ!' },
        { status: 502 }
      );
    }

    const fileId = String(result.fileId).trim();
    const finalFileName = String(result.fileName || safeFileName || originalName).trim();
    const viewUrl =
      String(result.viewUrl || '').trim() ||
      `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view?usp=sharing`;
    const previewUrl =
      String(result.previewUrl || '').trim() ||
      `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
    const downloadUrl =
      String(result.downloadUrl || '').trim() ||
      `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;

    return NextResponse.json({
      ok: true,
      attachment: {
        id: fileId,
        fileId,
        fileName: finalFileName,
        originalName,
        mimeType,
        kind: classifyAttachmentKind(mimeType, finalFileName),
        sizeBytes: buffer.byteLength,
        viewUrl,
        previewUrl,
        downloadUrl,
        uploadedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('[api/upload-topic-drive] Error:', error);
    const msg =
      error?.name === 'AbortError'
        ? 'ការ Upload ទៅ Google Drive អស់ពេលកំណត់ (Timeout)។ សូមសាកល្បងម្តងទៀត!'
        : error?.message || 'មិនអាច Upload ទៅ Google Drive បានទេ';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

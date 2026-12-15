import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { NextRequest, NextResponse } from 'next/server';
import {
  buildR2ObjectKey,
  buildR2ProxyUrl,
  buildR2PublicUrl,
  getR2Client,
  getR2Status,
  sanitizeR2ObjectKey,
} from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_DIRECT_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB via Next.js server route

export async function GET(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) {
    return NextResponse.json(
      {
        error: `Cloudflare R2 មិនទាន់បានភ្ជាប់ទេ (ខ្វះ៖ ${status.missingKeys.join(', ')})`,
        configured: false,
      },
      { status: 400 }
    );
  }

  try {
    const prefixRaw = req.nextUrl.searchParams.get('prefix') || '';
    const prefix = prefixRaw ? sanitizeR2ObjectKey(prefixRaw) || '' : '';
    const delimiter = req.nextUrl.searchParams.get('flat') === '1' ? undefined : '/';
    const continuationToken = req.nextUrl.searchParams.get('continuationToken') || undefined;
    const limitNum = Number(req.nextUrl.searchParams.get('limit') || '100');
    const maxKeys = Number.isFinite(limitNum) ? Math.max(1, Math.min(500, Math.floor(limitNum))) : 100;

    const { client, config } = getR2Client();
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: config.bucketName,
        Prefix: prefix || undefined,
        Delimiter: delimiter,
        ContinuationToken: continuationToken,
        MaxKeys: maxKeys,
      })
    );

    const folders = (res.CommonPrefixes || [])
      .map((p) => String(p.Prefix || ''))
      .filter(Boolean);

    const files = (res.Contents || [])
      .filter((item) => item.Key && !item.Key.endsWith('/'))
      .map((item) => {
        const key = String(item.Key);
        const fileName = key.split('/').pop() || key;
        return {
          key,
          fileName,
          sizeBytes: Number(item.Size || 0),
          lastModified: item.LastModified ? item.LastModified.toISOString() : null,
          etag: item.ETag ? String(item.ETag).replace(/"/g, '') : undefined,
          proxyUrl: buildR2ProxyUrl(key),
          downloadUrl: buildR2ProxyUrl(key, { download: true }),
          publicUrl: buildR2PublicUrl(key, config.publicUrl),
        };
      })
      .sort((a, b) => {
        const ta = a.lastModified ? Date.parse(a.lastModified) : 0;
        const tb = b.lastModified ? Date.parse(b.lastModified) : 0;
        return tb - ta;
      });

    return NextResponse.json({
      bucketName: config.bucketName,
      prefix,
      folders,
      files,
      isTruncated: Boolean(res.IsTruncated),
      nextContinuationToken: res.NextContinuationToken || null,
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/files GET]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចទាញបញ្ជីឯកសារពី R2 បានទេ' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) {
    return NextResponse.json(
      {
        error: `Cloudflare R2 មិនទាន់បានកំណត់ក្នុង .env.local ទេ (ខ្វះ៖ ${status.missingKeys.join(', ')})`,
      },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const folder = formData.get('folder')?.toString() || 'general_files';
    const customName = formData.get('fileName')?.toString();
    const explicitKeyRaw = formData.get('key')?.toString();

    if (!file || typeof (file as Blob).arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'មិនមានឯកសារសម្រាប់ Upload ទេ' }, { status: 400 });
    }

    const blob = file as File;
    const arrayBuffer = await blob.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      return NextResponse.json({ error: 'ឯកសារទទេ មិនអាច Upload បានទេ' }, { status: 400 });
    }
    if (arrayBuffer.byteLength > MAX_DIRECT_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error:
            'ទំហំឯកសារធំជាង 50MB! សម្រាប់ឯកសារធំជាង 50MB សូមប្រើ Presigned URL (/api/r2/presign)។',
        },
        { status: 413 }
      );
    }

    const originalName = (customName || blob.name || `file_${Date.now()}`).trim();
    const key = explicitKeyRaw
      ? sanitizeR2ObjectKey(explicitKeyRaw)
      : buildR2ObjectKey(folder, originalName);

    if (!key) {
      return NextResponse.json({ error: 'ផ្លូវឯកសារ (Key) មិនត្រឹមត្រូវ' }, { status: 400 });
    }

    const contentType = blob.type?.trim() || 'application/octet-stream';
    const { client, config } = getR2Client();

    await client.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: key,
        Body: Buffer.from(arrayBuffer),
        ContentType: contentType,
        Metadata: {
          originalname: encodeURIComponent(originalName).slice(0, 256),
        },
      })
    );

    const proxyUrl = buildR2ProxyUrl(key);
    const downloadUrl = buildR2ProxyUrl(key, { download: true });
    const publicUrl = buildR2PublicUrl(key, config.publicUrl);

    return NextResponse.json({
      ok: true,
      key,
      bucketName: config.bucketName,
      fileName: originalName,
      sizeBytes: arrayBuffer.byteLength,
      contentType,
      url: publicUrl || proxyUrl,
      proxyUrl,
      downloadUrl,
      publicUrl,
    });
  } catch (error: unknown) {
    const err = error as {
      Code?: string;
      name?: string;
      message?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const code = err?.$metadata?.httpStatusCode;
    const isAccessDenied =
      code === 403 || err?.Code === 'AccessDenied' || err?.name === 'AccessDenied';
    console.error('[api/r2/files POST]', error);
    return NextResponse.json(
      {
        error: isAccessDenied
          ? 'គ្មានសិទ្ធិ Upload ទៅ R2 ទេ (Access Denied 403)! API Token នេះប្រហែលមានតែសិទ្ធិអាន (Object Read only) — សូមកែ ឬបង្កើត R2 API Token ថ្មីដោយជ្រើសសិទ្ធិ "Object Read & Write" ក្នុង Cloudflare Dashboard រួចប្តូរ Keys ក្នុង .env.local។'
          : err?.message || 'Upload ទៅ Cloudflare R2 បរាជ័យ',
      },
      { status: isAccessDenied ? 403 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) {
    return NextResponse.json(
      { error: 'Cloudflare R2 មិនទាន់បានភ្ជាប់ទេ' },
      { status: 400 }
    );
  }

  try {
    let rawKey = req.nextUrl.searchParams.get('key') || '';
    if (!rawKey) {
      const body = await req.json().catch(() => ({}));
      if (body && typeof body.key === 'string') {
        rawKey = body.key;
      }
    }

    const key = sanitizeR2ObjectKey(rawKey);
    if (!key) {
      return NextResponse.json({ error: 'Key ឯកសារមិនត្រឹមត្រូវ' }, { status: 400 });
    }

    const { client, config } = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      })
    );

    return NextResponse.json({ ok: true, key });
  } catch (error: unknown) {
    const err = error as {
      Code?: string;
      name?: string;
      message?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const code = err?.$metadata?.httpStatusCode;
    const isAccessDenied =
      code === 403 || err?.Code === 'AccessDenied' || err?.name === 'AccessDenied';
    console.error('[api/r2/files DELETE]', error);
    return NextResponse.json(
      {
        error: isAccessDenied
          ? 'គ្មានសិទ្ធិលុបឯកសារក្នុង R2 ទេ (Access Denied 403)! សូមពិនិត្យថា R2 API Token មានសិទ្ធិ "Object Read & Write"។'
          : err?.message || 'លុបឯកសារពី R2 បរាជ័យ',
      },
      { status: isAccessDenied ? 403 : 500 }
    );
  }
}

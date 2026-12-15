import { NextRequest, NextResponse } from 'next/server';
import {
  buildR2ObjectKey,
  buildR2ProxyUrl,
  buildR2PublicUrl,
  getR2Config,
  getR2PresignedDownloadUrl,
  getR2PresignedUploadUrl,
  getR2Status,
  sanitizeR2ObjectKey,
} from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) {
    return NextResponse.json(
      { error: `Cloudflare R2 មិនទាន់បានកំណត់ទេ (ខ្វះ៖ ${status.missingKeys.join(', ')})` },
      { status: 400 }
    );
  }

  try {
    const body = await req.json();
    const action = body?.action === 'put' ? 'put' : 'get';

    if (action === 'put') {
      const fileName = String(body?.fileName || '').trim();
      const folder = String(body?.folder || 'general_files').trim();
      const contentType = String(body?.contentType || 'application/octet-stream').trim();
      const explicitKey = typeof body?.key === 'string' ? sanitizeR2ObjectKey(body.key) : null;

      const key = explicitKey || buildR2ObjectKey(folder, fileName || `upload_${Date.now()}`);
      const uploadUrl = await getR2PresignedUploadUrl({
        key,
        contentType,
        expiresInSeconds: Number(body?.expiresIn) || 900,
      });

      const cfg = getR2Config();
      const proxyUrl = buildR2ProxyUrl(key);
      const publicUrl = buildR2PublicUrl(key, cfg.publicUrl);

      return NextResponse.json({
        ok: true,
        action: 'put',
        key,
        uploadUrl,
        url: publicUrl || proxyUrl,
        proxyUrl,
        publicUrl,
        expiresInSeconds: Math.max(60, Math.min(3600, Number(body?.expiresIn) || 900)),
      });
    }

    const key = sanitizeR2ObjectKey(String(body?.key || ''));
    if (!key) {
      return NextResponse.json({ error: 'សូមផ្តល់ Key ឯកសារត្រឹមត្រូវ' }, { status: 400 });
    }

    const downloadUrl = await getR2PresignedDownloadUrl({
      key,
      expiresInSeconds: Number(body?.expiresIn) || 3600,
      downloadFileName: typeof body?.downloadFileName === 'string' ? body.downloadFileName : undefined,
    });

    return NextResponse.json({
      ok: true,
      action: 'get',
      key,
      url: downloadUrl,
      expiresInSeconds: Math.max(60, Math.min(86400, Number(body?.expiresIn) || 3600)),
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error('[api/r2/presign POST]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចបង្កើត Presigned URL បានទេ' },
      { status: 500 }
    );
  }
}

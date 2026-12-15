import { GetObjectCommand } from '@aws-sdk/client-s3';
import { NextRequest, NextResponse } from 'next/server';
import { getR2Client, getR2Status, sanitizeR2ObjectKey } from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const status = getR2Status();
  if (!status.configured) {
    return NextResponse.json({ error: 'Cloudflare R2 មិនទាន់បានកំណត់ទេ' }, { status: 503 });
  }

  const rawKey = req.nextUrl.searchParams.get('key') || '';
  const key = sanitizeR2ObjectKey(rawKey);
  if (!key) {
    return NextResponse.json({ error: 'Key ឯកសារមិនត្រឹមត្រូវ' }, { status: 400 });
  }

  const forceDownload = req.nextUrl.searchParams.get('download') === '1';

  try {
    const { client, config } = getR2Client();
    const obj = await client.send(
      new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      })
    );

    if (!obj.Body) {
      return NextResponse.json({ error: 'រកមិនឃើញឯកសារនេះទេ' }, { status: 404 });
    }

    const bytes = await obj.Body.transformToByteArray();
    const buffer = Buffer.from(bytes);
    const fileName = key.split('/').pop() || 'file';
    const contentType = obj.ContentType || 'application/octet-stream';
    const dispositionType = forceDownload ? 'attachment' : 'inline';
    const encodedName = encodeURIComponent(fileName);
    const asciiFallback = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'file';

    const headers = new Headers();
    headers.set('Content-Type', contentType);
    headers.set('Content-Length', String(buffer.byteLength));
    headers.set(
      'Content-Disposition',
      `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`
    );
    headers.set('Cache-Control', 'private, max-age=3600');
    if (obj.ETag) headers.set('ETag', obj.ETag);

    return new NextResponse(buffer, { status: 200, headers });
  } catch (error: unknown) {
    const err = error as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
    const code = err?.$metadata?.httpStatusCode;
    if (code === 404 || err?.name === 'NoSuchKey') {
      return NextResponse.json({ error: 'រកមិនឃើញឯកសារក្នុង R2 ទេ' }, { status: 404 });
    }
    console.error('[api/r2/file GET]', error);
    return NextResponse.json(
      { error: err?.message || 'មិនអាចទាញឯកសារពី R2 បានទេ' },
      { status: 500 }
    );
  }
}

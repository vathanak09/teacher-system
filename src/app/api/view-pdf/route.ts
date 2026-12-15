import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getR2PublicHostname } from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PDF_HOSTS = new Set([
  'res.cloudinary.com',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'drive.google.com',
  'drive.usercontent.google.com',
  'docs.google.com',
]);

function normalizeSourcePdfUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    const r2Host = getR2PublicHostname();
    const isAllowed = ALLOWED_PDF_HOSTS.has(host) || Boolean(r2Host && host === r2Host);
    if (!isAllowed) return null;

    // Convert standard Google Drive file viewer link into direct download stream URL
    if (parsed.hostname.toLowerCase() === 'drive.google.com') {
      const m = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      const id = m?.[1] || parsed.searchParams.get('id');
      if (id) {
        return new URL(
          `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`
        );
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractCloudinaryRawPublicId(urlObj: URL, explicitPublicId?: string | null): string | null {
  if (explicitPublicId && explicitPublicId.trim()) return explicitPublicId.trim();
  if (urlObj.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
  // Pattern: /<cloud>/raw/upload/v123456/<public_id...> or /<cloud>/raw/upload/<public_id...>
  const match = urlObj.pathname.match(/\/raw\/upload\/(?:v\d+\/)?(.+)$/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return null;
}

function buildCloudinarySignedRawDownloadUrl(
  cloudName: string,
  apiKey: string,
  apiSecret: string,
  publicId: string
): string {
  const timestamp = Math.round(Date.now() / 1000).toString();
  const params: Record<string, string> = {
    attachment: 'false',
    public_id: publicId,
    timestamp,
    type: 'upload',
  };
  const strToSign =
    Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&') + apiSecret;
  const signature = crypto.createHash('sha1').update(strToSign).digest('hex');

  const qs = new URLSearchParams({
    ...params,
    api_key: apiKey,
    signature,
  });
  return `https://api.cloudinary.com/v1_1/${cloudName}/raw/download?${qs.toString()}`;
}

export async function GET(req: NextRequest) {
  try {
    const rawUrl = req.nextUrl.searchParams.get('url') || '';
    const explicitPublicId = req.nextUrl.searchParams.get('publicId');
    const fileNameParam = (req.nextUrl.searchParams.get('name') || 'document.pdf').trim();
    const forceDownload = req.nextUrl.searchParams.get('download') === '1';

    const parsed = normalizeSourcePdfUrl(rawUrl);
    if (!parsed) {
      return NextResponse.json({ error: 'PDF URL មិនត្រឹមត្រូវ ឬមិនអនុញ្ញាត' }, { status: 400 });
    }

    let upstream = await fetch(parsed.href, {
      redirect: 'follow',
      cache: 'no-store',
    });

    // If drive.usercontent.google.com fails or returns HTML, retry classic Google Drive direct export
    const upstreamCt = (upstream.headers.get('content-type') || '').toLowerCase();
    if (
      parsed.hostname.toLowerCase() === 'drive.usercontent.google.com' &&
      (!upstream.ok || upstreamCt.includes('text/html'))
    ) {
      const driveId = parsed.searchParams.get('id');
      if (driveId) {
        upstream = await fetch(
          `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`,
          { redirect: 'follow', cache: 'no-store' }
        );
      }
    }

    // If Cloudinary free-tier blocks direct raw PDF delivery (401/403), transparently use signed API download
    if (
      !upstream.ok &&
      (upstream.status === 401 || upstream.status === 403) &&
      parsed.hostname.toLowerCase() === 'res.cloudinary.com'
    ) {
      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;
      const publicId = extractCloudinaryRawPublicId(parsed, explicitPublicId);

      if (cloudName && apiKey && apiSecret && publicId) {
        const signedUrl = buildCloudinarySignedRawDownloadUrl(
          cloudName,
          apiKey,
          apiSecret,
          publicId
        );
        upstream = await fetch(signedUrl, {
          redirect: 'follow',
          cache: 'no-store',
        });
      }
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `មិនអាចទាញយកឯកសារ PDF បានទេ (${upstream.status})` },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const pdfBytes = await upstream.arrayBuffer();
    const safeName = fileNameParam.replace(/[\\/:*?"<>|\r\n]+/g, '_');
    const finalName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
    const asciiName = finalName.replace(/[^\x20-\x7E]/g, '_') || 'document.pdf';
    const utf8Name = encodeURIComponent(finalName);

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${forceDownload ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${utf8Name}`,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err: any) {
    console.error('[api/view-pdf] Error:', err);
    return NextResponse.json({ error: err?.message || 'PDF proxy error' }, { status: 500 });
  }
}

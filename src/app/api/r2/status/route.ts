import { HeadBucketCommand } from '@aws-sdk/client-s3';
import { NextRequest, NextResponse } from 'next/server';
import { getR2Client, getR2Status } from '@/lib/r2Client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const status = getR2Status();
  const shouldTest = req.nextUrl.searchParams.get('test') === '1';

  if (!shouldTest) {
    return NextResponse.json(status);
  }

  if (!status.configured) {
    return NextResponse.json(
      {
        ...status,
        connected: false,
        error: `មិនទាន់មានការកំណត់ R2 គ្រប់គ្រាន់ក្នុង .env.local (ខ្វះ៖ ${status.missingKeys.join(', ')})`,
      },
      { status: 400 }
    );
  }

  const startedAt = Date.now();
  try {
    const { client, config } = getR2Client();
    await client.send(new HeadBucketCommand({ Bucket: config.bucketName }));
    const latencyMs = Date.now() - startedAt;

    return NextResponse.json({
      ...status,
      connected: true,
      latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const errObj = error as {
      name?: string;
      message?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const httpCode = errObj?.$metadata?.httpStatusCode;
    let friendlyError = errObj?.message || 'មិនអាចភ្ជាប់ទៅ Cloudflare R2 បានទេ';
    if (httpCode === 404 || errObj?.name === 'NotFound') {
      friendlyError = `រកមិនឃើញ Bucket "${status.bucketName}" លើ Cloudflare R2 ទេ! សូមពិនិត្យ R2_BUCKET_NAME។`;
    } else if (httpCode === 403 || errObj?.name === 'Forbidden') {
      friendlyError =
        'គ្មានសិទ្ធិចូលប្រើ Bucket នេះទេ (403)! សូមពិនិត្យ R2_ACCESS_KEY_ID និង R2_SECRET_ACCESS_KEY។';
    }

    return NextResponse.json(
      {
        ...status,
        connected: false,
        latencyMs: Date.now() - startedAt,
        error: friendlyError,
      },
      { status: httpCode && httpCode >= 400 && httpCode < 600 ? httpCode : 500 }
    );
  }
}

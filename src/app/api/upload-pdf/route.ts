import { NextResponse } from 'next/server';
import crypto from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB max PDF upload

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const folderParam = formData.get('folder')?.toString() || 'post_pdfs';

    if (!file || typeof (file as Blob).arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'មិនមានឯកសារ PDF សម្រាប់ Upload ទេ' }, { status: 400 });
    }

    const blob = file as File;
    const buffer = await blob.arrayBuffer();
    if (buffer.byteLength === 0) {
      return NextResponse.json({ error: 'ឯកសារ PDF ទទេ' }, { status: 400 });
    }
    if (buffer.byteLength > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: 'ទំហំឯកសារ PDF ធំជាង 15MB! សូមបង្រួមទំហំ PDF មុន Upload។' },
        { status: 413 }
      );
    }

    // Validate genuine PDF header (%PDF-)
    const headerStr = Buffer.from(buffer.slice(0, 10)).toString('latin1');
    if (!headerStr.includes('%PDF-')) {
      return NextResponse.json(
        { error: 'អនុញ្ញាត Upload តែឯកសារ PDF (.pdf) ត្រឹមត្រូវប៉ុណ្ណោះ!' },
        { status: 400 }
      );
    }

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({ error: 'Cloudinary config missing' }, { status: 500 });
    }

    const timestamp = Math.round(Date.now() / 1000).toString();
    const rawName = (formData.get('fileName')?.toString() || blob.name || `document_${timestamp}.pdf`).trim();
    const cleanBase = rawName
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);
    const safePublicId = `${cleanBase || 'pdf'}_${timestamp}_${Math.random().toString(36).slice(2, 6)}.pdf`;

    const paramsToSign: Record<string, string> = {
      folder: folderParam,
      public_id: safePublicId,
      timestamp,
    };

    const sortedKeys = Object.keys(paramsToSign).sort();
    const strToSign = sortedKeys.map((k) => `${k}=${paramsToSign[k]}`).join('&') + apiSecret;
    const signature = crypto.createHash('sha1').update(strToSign).digest('hex');

    const cloudinaryFormData = new FormData();
    cloudinaryFormData.append('file', new Blob([buffer], { type: 'application/pdf' }), safePublicId);
    cloudinaryFormData.append('api_key', apiKey);
    cloudinaryFormData.append('timestamp', timestamp);
    cloudinaryFormData.append('folder', folderParam);
    cloudinaryFormData.append('public_id', safePublicId);
    cloudinaryFormData.append('signature', signature);

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`,
      {
        method: 'POST',
        body: cloudinaryFormData,
      }
    );

    const data = await uploadRes.json();
    if (!uploadRes.ok) {
      console.error('[api/upload-pdf] Cloudinary error:', data);
      return NextResponse.json(
        { error: data?.error?.message || 'Upload PDF failed' },
        { status: uploadRes.status }
      );
    }

    return NextResponse.json({
      url: data.secure_url,
      publicId: data.public_id,
      fileName: rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`,
      sizeBytes: buffer.byteLength,
    });
  } catch (error: any) {
    console.error('[api/upload-pdf] Error:', error);
    return NextResponse.json({ error: error?.message || 'Upload PDF error' }, { status: 500 });
  }
}

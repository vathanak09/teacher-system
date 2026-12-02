import { NextRequest, NextResponse } from 'next/server';
import { parseGoogleDocUrl } from '@/utils/googleDocs';
import { parseGoogleDocExportHtml } from '@/utils/googleDocHtmlParser';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function looksLikeGoogleSignInPage(finalUrl: string, html: string): boolean {
  const lowerUrl = (finalUrl || '').toLowerCase();
  if (lowerUrl.includes('accounts.google.com')) return true;

  const headSlice = html.slice(0, 6000).toLowerCase();
  if (
    headSlice.includes('accounts.google.com/servicelogin') ||
    headSlice.includes('accounts.google.com/v3/signin') ||
    headSlice.includes('id="gaia_loginform"') ||
    headSlice.includes('<title>google docs: sign-in</title>') ||
    headSlice.includes('<title>sign in - google accounts</title>')
  ) {
    return true;
  }

  return false;
}

export async function GET(req: NextRequest) {
  try {
    const rawUrl = req.nextUrl.searchParams.get('url') || '';
    const parsed = parseGoogleDocUrl(rawUrl);

    if (!parsed.isValid || !parsed.htmlExportUrl) {
      return NextResponse.json(
        {
          ok: false,
          unsupported: true,
          error: 'Link នេះមិនគាំទ្រការទាញមាតិកា (Outline) ដោយស្វ័យប្រវត្តិទេ។',
        },
        { status: 200 }
      );
    }

    const upstream = await fetch(parsed.htmlExportUrl, {
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      headers: {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (compatible; BSIS-DocOutlineReader/1.0)',
      },
    });

    if (upstream.status === 401 || upstream.status === 403) {
      return NextResponse.json(
        {
          ok: false,
          requiresAuth: true,
          error:
            'ឯកសារនេះមិនទាន់បើក Share "Anyone with the link" ទេ ដូច្នេះមិនអាចទាញ Outline បានទេ។',
        },
        { status: 200 }
      );
    }

    if (!upstream.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `មិនអាចទាញទិន្នន័យពី Google Docs បានទេ (${upstream.status})`,
        },
        { status: 200 }
      );
    }

    const html = await upstream.text();

    if (looksLikeGoogleSignInPage(upstream.url || '', html)) {
      return NextResponse.json(
        {
          ok: false,
          requiresAuth: true,
          error:
            'ឯកសារនេះត្រូវការសិទ្ធិចូល (Sign-in)។ សូមបើក Share: "Anyone with the link" ដើម្បីប្រើមុខងារ Outline & Hyperlinks។',
        },
        { status: 200 }
      );
    }

    const extracted = parseGoogleDocExportHtml(html, parsed.docId);

    return NextResponse.json(
      {
        ok: true,
        docId: parsed.docId || null,
        sourceType: parsed.sourceType || null,
        title: extracted.title,
        styles: extracted.styles,
        bodyHtml: extracted.bodyHtml,
        outline: extracted.outline,
        links: extracted.links,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, max-age=120',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  } catch (err: any) {
    console.error('[api/google-doc-html] Error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'មានបញ្ហាក្នុងការទាញមាតិកា Google Docs។',
      },
      { status: 200 }
    );
  }
}

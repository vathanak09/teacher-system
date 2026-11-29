import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_HTML_BYTES = 15 * 1024 * 1024; // 15 MB safety ceiling

function runExecFile(
  bin: string,
  args: string[],
  timeoutMs: number
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(Object.assign(err, { stdout, stderr }));
        } else {
          resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
        }
      }
    );
  });
}

async function findChromiumExecutable(): Promise<string | null> {
  const candidates: string[] = [];

  if (process.env.CHROME_EXECUTABLE_PATH) {
    candidates.push(process.env.CHROME_EXECUTABLE_PATH);
  }
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    candidates.push(process.env.PUPPETEER_EXECUTABLE_PATH);
  }

  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localApp ? path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge'
    );
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function sanitizePdfHtml(rawHtml: string): string {
  // Strip any executable script tags or inline event handlers for defense-in-depth
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function sanitizeDownloadName(raw: unknown): string {
  const cleaned = String(raw || 'document')
    .trim()
    .replace(/[\\/:*?"<>|\r\n]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 120);
  return cleaned || 'document';
}

export async function POST(req: NextRequest) {
  let tempDir: string | null = null;
  try {
    const body = await req.json();
    const rawHtml = typeof body?.html === 'string' ? body.html : '';
    const fileName = sanitizeDownloadName(body?.fileName);

    if (!rawHtml.trim()) {
      return NextResponse.json({ error: 'Missing HTML content' }, { status: 400 });
    }
    if (Buffer.byteLength(rawHtml, 'utf8') > MAX_HTML_BYTES) {
      return NextResponse.json({ error: 'Document too large' }, { status: 413 });
    }

    const browserBin = await findChromiumExecutable();
    if (!browserBin) {
      return NextResponse.json(
        { error: 'Vector PDF engine unavailable on this host', fallback: 'browser_print' },
        { status: 503 }
      );
    }

    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bsis-vec-pdf-'));
    const htmlPath = path.join(tempDir, 'document.html');
    const pdfPath = path.join(tempDir, 'output.pdf');
    const profileDir = path.join(tempDir, 'profile');

    const safeHtml = sanitizePdfHtml(rawHtml);
    await fs.writeFile(htmlPath, safeHtml, 'utf8');

    const fileUrl = pathToFileURL(htmlPath).href;
    const baseArgs = [
      '--disable-gpu',
      '--disable-extensions',
      '--disable-sync',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-software-rasterizer',
      '--allow-file-access-from-files',
      '--run-all-compositor-stages-before-draw',
      '--virtual-time-budget=6500',
      '--no-pdf-header-footer',
      `--user-data-dir=${profileDir}`,
      `--print-to-pdf=${pdfPath}`,
    ];
    if (process.platform === 'linux') {
      baseArgs.push('--no-sandbox', '--disable-setuid-sandbox');
    }

    let rendered = false;
    for (const headlessFlag of ['--headless=new', '--headless']) {
      try {
        await runExecFile(browserBin, [headlessFlag, ...baseArgs, fileUrl], 35000);
        const stat = await fs.stat(pdfPath).catch(() => null);
        if (stat && stat.size > 200) {
          rendered = true;
          break;
        }
      } catch {
        // try legacy --headless if --headless=new failed
      }
    }

    if (!rendered) {
      return NextResponse.json(
        { error: 'Failed to generate vector PDF', fallback: 'browser_print' },
        { status: 503 }
      );
    }

    const pdfBytes = await fs.readFile(pdfPath);
    const encodedAscii = fileName.replace(/[^\x20-\x7E]/g, '_') || 'document';
    const encodedUtf8 = encodeURIComponent(`${fileName}.pdf`);

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${encodedAscii}.pdf"; filename*=UTF-8''${encodedUtf8}`,
        'Cache-Control': 'no-store',
        'X-PDF-Engine': 'chromium-vector-text',
      },
    });
  } catch (err) {
    console.error('[api/export-pdf] Error:', err);
    return NextResponse.json(
      { error: 'PDF generation failed', fallback: 'browser_print' },
      { status: 500 }
    );
  } finally {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

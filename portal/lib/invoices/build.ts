/**
 * Compile one invoice: .tex + logo → PDF bytes.
 *
 * TWO BACKENDS, ONE CONTRACT:
 *
 *   tectonic (default)  a local engine, 10 MB static binary, nothing leaves
 *                       the box. Installed in the jobs image.
 *   http                LaTeX-on-HTTP (latex.ytotech.com), an open beta with
 *                       no key. It compiles the same XeLaTeX document in
 *                       about two seconds and needs no image change at all.
 *
 * WHY LOCAL IS THE DEFAULT. An invoice carries the customer's name, e-mail,
 * and what they paid. Sending that to a third-party service is a data
 * transfer, and a production invoicing pipeline should not make it because
 * a build was easier. `INVOICE_LATEX_BACKEND=http` opts in, explicitly, and
 * docs/invoices.md states what leaves the box when it does.
 *
 * WHY THE TECTONIC PATH IS STILL A CHILD PROCESS. Tectonic is a LaTeX
 * engine, not a library; it reads a document and writes a PDF. A scratch
 * directory per invoice keeps two concurrent builds from sharing an aux
 * file, and the logo is copied in so the .tex carries a bare filename (no
 * absolute path leaking into a customer document).
 */

import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { tunisDateIso } from './format';
import { renderInvoiceLatex } from './latex';
import { invoiceVerifyBaseUrl, invoiceVerifySecret, sealOf, sealQuery, signSeal } from './verify';
import type { InvoiceDocument } from './types';

const run = promisify(execFile);

export type LatexBackend = 'tectonic' | 'http';

export const DEFAULT_LATEX_HTTP_URL = 'https://latex.ytotech.com/builds/sync';

/** Which engine to use. Anything but `http` is the local default. */
export function latexBackendFromEnv(env: Record<string, string | undefined> = process.env): LatexBackend {
  return (env.INVOICE_LATEX_BACKEND ?? '').trim().toLowerCase() === 'http' ? 'http' : 'tectonic';
}

export function latexHttpUrlFromEnv(env: Record<string, string | undefined> = process.env): string {
  return env.INVOICE_LATEX_HTTP_URL?.trim() || DEFAULT_LATEX_HTTP_URL;
}

/** The URL the QR encodes: the seal's fields plus its signature. */
export function verificationUrlFor(
  secret: string,
  doc: InvoiceDocument,
  baseUrl: string,
): string {
  const seal = sealOf(doc.number, doc.totalMillimes, tunisDateIso(doc.issuedAt));
  const url = new URL('/admin/invoices/verify', baseUrl);
  url.search = sealQuery(seal, signSeal(secret, seal)).toString();
  return url.toString();
}

export interface CompileOptions {
  template: string;
  /** Absolute path to the black lockup PNG. */
  logoPath: string;
  /** Override the env-selected backend (the CLI and the tests use this). */
  backend?: LatexBackend;
  /** Override the HTTP endpoint. */
  httpUrl?: string;
  /** Keep the scratch directory (the .tex and the log) for debugging. */
  keepDir?: boolean;
  /** Where to write the PDF when the caller wants it on disk too. */
  savePdfTo?: string;
}

/**
 * POST the document to LaTeX-on-HTTP and return the PDF.
 *
 * The body is the rendered .tex plus the logo as a base64 resource — no key,
 * no secret, no database row. The response is checked for the PDF magic bytes
 * before it is trusted: a JSON error can arrive with a 200-shaped content type
 * on a proxy, and a stored non-PDF would only be discovered by a customer.
 */
async function compileViaHttp(tex: string, logoPath: string, url: string): Promise<Buffer> {
  const logo = await readFile(logoPath);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      compiler: 'xelatex',
      resources: [
        { main: true, content: tex },
        { path: 'logo.png', file: logo.toString('base64') },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });

  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) {
    throw new Error(
      `LaTeX-on-HTTP failed (${res.status}): ${buf.toString('utf8').slice(0, 600)}`,
    );
  }
  if (buf.subarray(0, 4).toString('latin1') !== '%PDF') {
    throw new Error('LaTeX-on-HTTP returned a non-PDF body');
  }
  return buf;
}

export async function compileInvoicePdf(
  doc: InvoiceDocument,
  options: CompileOptions,
): Promise<Buffer> {
  if (!options.template.includes('{{TOTAL}}')) {
    throw new Error('invoice template is empty or not the invoice template');
  }
  const secret = invoiceVerifySecret();
  const verificationUrl = secret ? verificationUrlFor(secret, doc, invoiceVerifyBaseUrl()) : null;
  const tex = renderInvoiceLatex(doc, options.template, {
    logoFilename: 'logo.png',
    verificationUrl,
  });

  const backend = options.backend ?? latexBackendFromEnv();
  if (backend === 'http') {
    const pdf = await compileViaHttp(tex, options.logoPath, options.httpUrl ?? latexHttpUrlFromEnv());
    if (options.savePdfTo) await writeFile(options.savePdfTo, pdf);
    return pdf;
  }

  const dir = await mkdtemp(join(tmpdir(), 'zaino-invoice-'));
  try {
    await writeFile(join(dir, 'invoice.tex'), tex, 'utf8');
    await copyFile(options.logoPath, join(dir, 'logo.png'));

    try {
      await run('tectonic', ['--keep-logs', 'invoice.tex'], {
        cwd: dir,
        timeout: 180_000,
        maxBuffer: 10 * 1024 * 1024,
      });
    } catch (e) {
      const err = e as NodeJS.ErrnoException & { stderr?: string };
      if (err.code === 'ENOENT') {
        throw new Error(
          'tectonic is not installed in this container; set INVOICE_LATEX_BACKEND=http or install it (see docs/invoices.md)',
        );
      }
      const log = err.stderr ? `: ${err.stderr.slice(0, 800)}` : '';
      throw new Error(`tectonic failed${log}`);
    }

    const pdf = await readFile(join(dir, 'invoice.pdf'));
    if (options.savePdfTo) await writeFile(options.savePdfTo, pdf);
    return pdf;
  } finally {
    if (options.keepDir) {
      // eslint-disable-next-line no-console
      console.error(`invoice scratch kept at ${dir}`);
    } else {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

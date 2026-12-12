/**
 * Render an InvoiceDocument into the LaTeX template.
 *
 * THE TEMPLATE IS A REAL .tex FILE (template.tex), not a TypeScript string.
 * LaTeX is made of backslashes and braces, and a JS template literal eats
 * `\n`, `\t` and `\{` before LaTeX ever sees them; keeping the document in
 * its own file makes it editable by anyone who knows LaTeX and removes that
 * whole class of bug. Values are substituted as `{{TOKEN}}` after being
 * escaped in format.ts.
 *
 * A RENDER THAT LEAVES A TOKEN BEHIND THROWS. Shipping an invoice with
 * `{{TOTAL}}` printed on it is worse than failing the job, which is why the
 * check is at the end rather than a debug log.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  escapeLatex,
  formatDateFr,
  formatMillimes,
  formatUsdCents,
  formatVatRate,
} from './format';
import { code128Latex } from './code128';
import { INVOICE_TEMPLATE_FIELDS, type InvoiceDocument, type InvoiceParty } from './types';

/** The template shipped with the jobs image (`lib/` is copied wholesale). */
export function templatePath(cwd: string = process.cwd()): string {
  return join(cwd, 'lib', 'invoices', 'template.tex');
}

export function loadTemplate(cwd: string = process.cwd()): string {
  return readFileSync(templatePath(cwd), 'utf8');
}

function partyBlock(party: InvoiceParty): string {
  const lines: string[] = [`\\textbf{${escapeLatex(party.name)}}`];
  if (party.address) lines.push(escapeLatex(party.address));
  // The phone carries the WhatsApp mark (fontawesome5, a vector glyph that
  // inherits the black text colour). The e-mail follows it, plain.
  const contact: string[] = [];
  if (party.phone) contact.push(`\\faWhatsapp{} ${escapeLatex(party.phone)}`);
  if (party.email) contact.push(escapeLatex(party.email));
  if (contact.length > 0) lines.push(contact.join(' · '));
  if (party.taxId) lines.push(`MF : ${escapeLatex(party.taxId)}`);
  if (party.registry) lines.push(`RC : ${escapeLatex(party.registry)}`);
  return `\\begin{tabular}{@{}l@{}}${lines.join('\\\\\n')}\\end{tabular}`;
}

function lineRows(doc: InvoiceDocument): string {
  return doc.lines
    .map((line) => {
      const period =
        line.periodStart && line.periodEnd
          ? `\\\\[0.6mm]{\\fontsize{7.5}{9}\\selectfont\\color{mid}${formatDateFr(line.periodStart)} – ${formatDateFr(line.periodEnd)}}`
          : '';
      return (
        `${escapeLatex(line.description)}${period} & ${line.quantity} & ` +
        `${formatMillimes(line.unitMillimes)} & ${formatMillimes(line.totalMillimes)} \\\\`
      );
    })
    .join('\n');
}

function vatRow(doc: InvoiceDocument): string {
  const label = doc.vatRateBps > 0 ? `TVA ${formatVatRate(doc.vatRateBps)}` : 'TVA non applicable';
  const amount = doc.vatRateBps > 0 ? formatMillimes(doc.vatMillimes) : '—';
  return `{\\fontsize{9}{12}\\selectfont\\color{mid}${label}} & {\\fontsize{9}{12}\\selectfont ${amount}} \\\\[1mm]`;
}

function paymentLine(doc: InvoiceDocument): string {
  const method = escapeLatex(doc.payment.method);
  const when = doc.payment.paidAt
    ? `Réglé le ${formatDateFr(doc.payment.paidAt)} par ${method}`
    : `En attente de règlement · ${method}`;
  const ref = doc.payment.reference
    ? `\\\\[1mm]{\\fontsize{8}{10}\\selectfont\\color{mid}Référence : ${escapeLatex(doc.payment.reference)}}`
    : '';
  return `${when}${ref}`;
}

function usdNote(doc: InvoiceDocument): string {
  if (doc.usdAmountCents === null || doc.usdAmountCents === undefined) return '';
  const rate =
    doc.fxRate !== null && doc.fxRate !== undefined
      ? ` · taux ${String(doc.fxRate).replace('.', ',')}`
      : '';
  return `\\vspace{2mm}{\\fontsize{7.5}{9}\\selectfont\\color{mid}\\hfill Équivalent au jour du paiement : ${formatUsdCents(doc.usdAmountCents)}${rate}}`;
}

function legalBlock(doc: InvoiceDocument): string {
  const s = doc.seller;
  const parts = [s.name, s.address, s.email, s.phone].filter(Boolean).map((v) => escapeLatex(v!));
  if (s.taxId) parts.push(`Matricule fiscal : ${escapeLatex(s.taxId)}`);
  if (s.registry) parts.push(`RC : ${escapeLatex(s.registry)}`);
  return `${parts.join(' · ')}\\\\[1mm]${escapeLatex(doc.number)} · document émis électroniquement`;
}

function noteBlock(doc: InvoiceDocument): string {
  if (!doc.note) return '';
  return `\\vspace{3mm}{\\fontsize{8}{10}\\selectfont\\color{mid}${escapeLatex(doc.note)}}`;
}

/** The substitution map, one entry per token the template declares. */
export function invoiceTokens(
  doc: InvoiceDocument,
  logoFilename: string,
): Record<(typeof INVOICE_TEMPLATE_FIELDS)[number], string> {
  return {
    NUMBER: escapeLatex(doc.number),
    ISSUED: formatDateFr(doc.issuedAt),
    LOGO: logoFilename,
    SELLER: partyBlock(doc.seller),
    LINES: lineRows(doc),
    SUBTOTAL: formatMillimes(doc.subtotalMillimes),
    VAT: vatRow(doc),
    TOTAL: formatMillimes(doc.totalMillimes),
    PAYMENT: paymentLine(doc),
    LEGAL: legalBlock(doc),
  };
}

/**
 * The barcode and the human-readable code under it.
 *
 * A tabular centres both on the widest line, which is the bars. The code is
 * the SAME string the bars encode: a scanner and a person must agree.
 */
function barcodeBlock(token: string): string {
  return (
    `\\begin{tabular}{@{}c@{}}${code128Latex(token)}\\\\[1.5mm]` +
    `{\\fontsize{6.5}{8}\\selectfont\\texttt{${escapeLatex(token)}}}\\end{tabular}`
  );
}

export interface RenderOptions {
  logoFilename?: string;
  /**
   * The signed per-invoice code, or null to omit the barcode. Optional on
   * purpose: without INVOICE_VERIFY_SECRET there is nothing honest to draw.
   */
  barcodeToken?: string | null;
}

export function renderInvoiceLatex(
  doc: InvoiceDocument,
  template: string,
  options: RenderOptions = {},
): string {
  let out = template;
  for (const [token, value] of Object.entries(invoiceTokens(doc, options.logoFilename ?? 'logo.png'))) {
    out = out.split(`{{${token}}}`).join(value);
  }
  // Optional blocks the field list does not cover.
  out = out.split('{{USD_NOTE}}').join(usdNote(doc));
  out = out.split('{{NOTE}}').join(noteBlock(doc));
  out = out.split('{{BARCODE}}').join(options.barcodeToken ? barcodeBlock(options.barcodeToken) : '');

  const leftover = /\{\{[A-Z0-9_]+\}\}/.exec(out);
  if (leftover) throw new Error(`invoice template left a token behind: ${leftover[0]}`);
  return out;
}

/**
 * The invoice email — pure: one frozen invoice document →
 * subject, plain-text body and branded HTML.
 *
 * NO DATABASE AND NO TRANSPORT IMPORT. The PDF is compiled and attached by
 * the job (`lib/invoices/email.ts`); this file only decides what the
 * customer reads, so its wording and figures are testable without Postgres
 * or SMTP.
 *
 * EVERY VALUE COMES FROM THE FROZEN DOCUMENT (`invoices.document`), never
 * from the live tables — the email and the attached PDF must say the same
 * thing even after the org is renamed or the plan re-priced.
 *
 * The payment block is printed as-is: an activation-code invoice says
 * "code d'activation (WhatsApp)" with the code's plan prefix and last four
 * characters, never "carte bancaire". The plaintext code is not stored
 * anywhere, so it cannot be repeated here either.
 */

import { formatDateFr, formatMillimes } from './format';
import { buttonHtml, detailRow, detailsTable, wrapEmail } from '@/lib/email/layout';
import type { InvoiceDocument } from './types';

/** The customer portal's billing page where every invoice is downloadable. */
export const BILLING_URL = 'https://zaino-ai.com/dashboard/billing';

function esc(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function periodLabel(doc: InvoiceDocument): string | null {
  const line = doc.lines[0];
  if (!line?.periodStart || !line?.periodEnd) return null;
  return `${formatDateFr(line.periodStart)} – ${formatDateFr(line.periodEnd)}`;
}

function planLabel(doc: InvoiceDocument): string {
  const first = doc.lines[0]?.description ?? 'Abonnement Zaino AI';
  // The line description of an activation-code invoice is
  // "Abonnement Zaino Pro — code d'activation"; the plan name is the head.
  return first.split(' — ')[0] ?? first;
}

export interface InvoiceEmailContent {
  subject: string;
  text: string;
  html: string;
}

export function invoiceEmailFor(doc: InvoiceDocument): InvoiceEmailContent {
  const subject = `Votre facture Zaino AI ${doc.number}`;
  const period = periodLabel(doc);
  const paidOn = doc.payment.paidAt ? formatDateFr(doc.payment.paidAt) : null;
  const total = formatMillimes(doc.totalMillimes);

  const textLines = [
    'Bonjour,',
    '',
    `Merci pour votre paiement. Votre facture ${doc.number} est jointe à ce message au format PDF.`,
    '',
    `Facture : ${doc.number}`,
    `Émise le : ${formatDateFr(doc.issuedAt)}`,
    `Abonnement : ${planLabel(doc)}`,
    ...(period ? [`Période : ${period}`] : []),
    `Total payé : ${total}`,
    `Moyen de paiement : ${doc.payment.method}`,
    ...(doc.payment.reference ? [`Référence : ${doc.payment.reference}`] : []),
    ...(paidOn ? [`Payé le : ${paidOn}`] : []),
    ...(doc.note ? ['', doc.note] : []),
    '',
    `Toutes vos factures sont disponibles dans votre espace : ${BILLING_URL}`,
    '',
    '—',
    'Zaino AI · zaino-ai.com · team@zaino-ai.com',
  ];
  const text = textLines.join('\n');

  const rows = [
    detailRow('Facture', `<span style="font-family:monospace;">${esc(doc.number)}</span>`),
    detailRow('Émise le', esc(formatDateFr(doc.issuedAt))),
    detailRow('Abonnement', esc(planLabel(doc))),
    ...(period ? [detailRow('Période', esc(period))] : []),
    detailRow('Total payé', `<strong>${esc(total)}</strong>`),
    detailRow('Moyen de paiement', esc(doc.payment.method)),
    ...(doc.payment.reference ? [detailRow('Référence', esc(doc.payment.reference))] : []),
    ...(paidOn ? [detailRow('Payé le', esc(paidOn))] : []),
  ].join('');

  const html = wrapEmail(
    `<p style="margin:0 0 12px 0;">Bonjour,</p>` +
      `<p style="margin:0 0 12px 0;">Merci pour votre paiement. Votre facture <strong>${esc(doc.number)}</strong> est jointe à ce message au format PDF.</p>` +
      detailsTable(rows) +
      (doc.note
        ? `<p style="margin:0 0 12px 0;color:#666666;font-size:13px;">${esc(doc.note)}</p>`
        : '') +
      buttonHtml(BILLING_URL, 'Voir mes factures') +
      `<p style="margin:0;color:#666666;font-size:13px;">Toutes vos factures sont disponibles dans votre espace.</p>`,
    { preheader: `Facture ${doc.number} · ${planLabel(doc)} · ${total}` },
  );

  return { subject, text, html };
}

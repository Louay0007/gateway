/**
 * Mail the invoice PDF to the customer.
 *
 * Runs in the jobs image: the portal runner has neither Tectonic nor
 * nodemailer, and the jobs image has both plus the SMTP/INVOICE env. The
 * queue is the invoices table itself (0074):
 *
 *   emailed_at IS NULL AND pdf IS NOT NULL AND status = 'issued'
 *
 * SCOPED TO ACTIVATION CODE REDEMPTIONS. A redeemed single-use code is the
 * self-service rail: the customer typed the code and expects the invoice
 * in their inbox; staff grants that predate this were handed over in
 * WhatsApp and are not re-mailed in a batch. Only invoices whose frozen
 * document carries `payment.rail = 'activation_code'` are sent.
 *
 * CLAIM BEFORE SEND. `email_attempts` is incremented with the atomic
 * UPDATE that wins the row, so two runners (or a manual CLI beside the
 * loop) cannot both send the same invoice. Success stamps `emailed_at` and
 * the transport message id; a failure stores the error and the next tick
 * retries, up to three attempts, then stops (the PDF is still downloadable
 * from billing).
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';
import { sendEmail } from '@/lib/email';
import { logoAttachments, TEAM_EMAIL } from '@/lib/email/layout';
import { log } from '@/lib/log';
import { invoiceEmailFor } from './email-message';
import type { InvoiceDocument } from './types';

const MAX_EMAIL_ATTEMPTS = 3;

export interface InvoiceEmailResult {
  scanned: number;
  sent: number;
  skipped: number;
  failed: number;
}

interface PendingRow {
  id: string;
  number: string;
  pdf: Buffer | Uint8Array;
  document: InvoiceDocument;
}

export async function sendPendingInvoiceEmails(limit = 5): Promise<InvoiceEmailResult> {
  const result: InvoiceEmailResult = { scanned: 0, sent: 0, skipped: 0, failed: 0 };

  const rows = (await db.execute(sql`
    SELECT id, number, pdf, document
      FROM invoices
     WHERE emailed_at IS NULL
       AND pdf IS NOT NULL
       AND status = 'issued'
       AND email_attempts < ${MAX_EMAIL_ATTEMPTS}
       AND document->'payment'->>'rail' = 'activation_code'
     ORDER BY issued_at ASC
     LIMIT ${limit}
  `)) as unknown as PendingRow[];

  result.scanned = rows.length;

  for (const row of rows) {
    // Atomic claim: increment attempts only on a row still owed an email.
    const claimed = (await db.execute(sql`
      UPDATE invoices
         SET email_attempts = email_attempts + 1
       WHERE id = ${row.id}::uuid
         AND emailed_at IS NULL
         AND email_attempts < ${MAX_EMAIL_ATTEMPTS}
       RETURNING email_attempts
    `)) as unknown as { email_attempts: number }[];
    if (claimed.length === 0) {
      result.skipped++;
      continue;
    }

    const doc = row.document;
    const to = doc.customer?.email;
    if (!to) {
      await db.execute(sql`
        UPDATE invoices
           SET email_attempts = ${MAX_EMAIL_ATTEMPTS},
               email_last_error = 'no_recipient_email',
               updated_at = now()
         WHERE id = ${row.id}::uuid
      `);
      log.warn('invoice email: no recipient in the document', {
        invoiceId: row.id,
        number: row.number,
      });
      result.skipped++;
      continue;
    }

    try {
      const content = invoiceEmailFor(doc);
      const pdf = Buffer.from(row.pdf);
      const res = await sendEmail({
        to,
        subject: content.subject,
        text: content.text,
        html: content.html,
        replyTo: TEAM_EMAIL,
        attachments: [
          {
            filename: `facture-${row.number}.pdf`,
            content: pdf.toString('base64'),
            contentType: 'application/pdf',
          },
          ...logoAttachments(),
        ],
      });
      await db.execute(sql`
        UPDATE invoices
           SET emailed_at = now(),
               email_message_id = ${res.id ?? null},
               email_last_error = NULL,
               updated_at = now()
         WHERE id = ${row.id}::uuid
      `);
      result.sent++;
      log.info('invoice emailed', {
        invoiceId: row.id,
        number: row.number,
        messageId: res.id ?? null,
      });
    } catch (e) {
      result.failed++;
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await db.execute(sql`
        UPDATE invoices
           SET email_last_error = ${message}, updated_at = now()
         WHERE id = ${row.id}::uuid
      `);
      log.error('invoice email failed', { invoiceId: row.id, number: row.number, error: message });
    }
  }

  return result;
}

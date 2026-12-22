/**
 * Prove the activation-code system against a real database.
 *
 *   make verify-activation-codes
 *
 * WHY A SCRIPT AND NOT ONLY A UNIT TEST. `tests/activation-codes.test.ts`
 * covers the pure rules (format, hashing, the state table). Everything
 * below is SQL and wiring a typechecker cannot see:
 *
 *   - the code row stores a hash and a hint, never the plaintext;
 *   - redemption is ONE atomic UPDATE — two concurrent redemptions of the
 *     same code cannot both win;
 *   - the subscription row is the org's ONE row (inserted or mutated in
 *     place), with the month starting NOW and ending one month later clamped;
 *   - the entitlement row is synced and the audit row is the
 *     `subscription.admin_granted` shape the invoice scan reads;
 *   - a paid month still running refuses the code WITHOUT burning it;
 *   - void / assignment / invalid / plan-eligibility each refuse honestly;
 *   - payments history reports rail `activation_code`;
 *   - invoice issuance picks the redemption up at the plan list price.
 *
 * Everything is namespaced `smoke-acode` and removed on the way out, even on
 * failure. The orgs created here have NO gateway team, so the push half of
 * `syncOrganizationEntitlements` iterates zero keys — no gateway required,
 * and the DB half of the sync still runs for real. `orgGatewayKeys()` still
 * asks the admin API for the key list, so when no gateway is up at the
 * admin base URL the script starts the tiny fake in
 * `scripts/fake-agentgateway-admin.mjs` for itself.
 */
import './env.mjs';

import { spawn } from 'node:child_process';
import { sql as pg } from '@/db';
import { db } from '@/db';
import {
  activationCodes,
  auditLog,
  organizationMembers,
  organizations,
  plans,
  staffUsers,
  subscriptions,
  users,
} from '@/db/schema';
import { and, eq, like, sql } from 'drizzle-orm';
import {
  createActivationCodes,
  redeemActivationCode,
  setActivationCodeActive,
  listActivationCodes,
  activationCodeRedemptions,
} from '@/lib/activation-codes/service';
import {
  hashCode,
  normalizeCode,
  periodFromRedemption,
  hintFor,
} from '@/lib/activation-codes/policy';
import { listCardPaymentHistory } from '@/lib/admin/payments';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}`, detail === undefined ? '' : JSON.stringify(detail, null, 2));
  }
}

const TAG = 'smoke-acode';

async function cleanup() {
  const orgs = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(like(organizations.slug, `${TAG}%`));
  const orgIds = orgs.map((o) => o.id);
  for (const id of orgIds) {
    // invoices restrict-deletes organizations; remove the smoke invoices first.
    await db.execute(sql`DELETE FROM invoices WHERE organization_id = ${id}::uuid`);
  }
  for (const id of orgIds) {
    await db.delete(auditLog).where(eq(auditLog.organizationId, id));
  }
  await db.delete(activationCodes).where(sql`created_by IN (SELECT id FROM staff_users WHERE email LIKE ${TAG + '%'})`);
  for (const id of orgIds) {
    await db.delete(organizations).where(eq(organizations.id, id));
  }
  await db.delete(users).where(like(users.email, `${TAG}%`));
  await db.delete(staffUsers).where(like(staffUsers.email, `${TAG}%`));
}

async function main() {
  console.log('activation codes — live-database smoke test\n');
  await cleanup();
  const fake = await ensureAdminApi();

  // ── Fixtures ──────────────────────────────────────────────────────
  const [staff] = await db
    .insert(staffUsers)
    .values({ email: `${TAG}-owner@example.test`, name: 'Smoke Owner', role: 'owner', username: `${TAG}-owner` })
    .returning({ id: staffUsers.id });

  const [userA] = await db
    .insert(users)
    .values({ authProvider: 'authjs', authId: `${TAG}-a`, email: `${TAG}-a@example.test`, emailVerifiedAt: new Date() })
    .returning({ id: users.id });
  const [userB] = await db
    .insert(users)
    .values({ authProvider: 'authjs', authId: `${TAG}-b`, email: `${TAG}-b@example.test`, emailVerifiedAt: new Date() })
    .returning({ id: users.id });

  const [orgA] = await db
    .insert(organizations)
    .values({ slug: `${TAG}-a`, name: 'Smoke Acode A' })
    .returning({ id: organizations.id });
  const [orgB] = await db
    .insert(organizations)
    .values({ slug: `${TAG}-b`, name: 'Smoke Acode B' })
    .returning({ id: organizations.id });
  await db.insert(organizationMembers).values([
    { organizationId: orgA!.id, userId: userA!.id, role: 'owner' },
    { organizationId: orgB!.id, userId: userB!.id, role: 'owner' },
  ]);

  const [pro] = await db.select().from(plans).where(eq(plans.code, 'pro')).limit(1);
  const [max] = await db.select().from(plans).where(eq(plans.code, 'max')).limit(1);
  const [enterprise] = await db.select().from(plans).where(eq(plans.code, 'enterprise')).limit(1);

  console.log('1. creation — form, storage, plan eligibility');
  const created = await createActivationCodes(staff!.id, { planCode: 'pro' });
  check('a pro code is created', created.ok === true && (created.codes?.length ?? 0) === 1, created);
  const plain = created.ok ? created.codes![0]!.code : '';
  const codeId = created.ok ? created.codes![0]!.id : '';
  check('the code looks like ZN-PRO-XXXX-XXXX', /^ZN-PRO-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(plain), plain);

  const stored = await db.select().from(activationCodes).where(eq(activationCodes.id, codeId));
  const row = stored[0];
  check('row stores SHA-256 of the normalised plaintext', row?.codeHash === hashCode(normalizeCode(plain)));
  check('row stores the 4-char hint', row?.hint === hintFor(normalizeCode(plain)));
  check('plaintext is NOT stored anywhere in the row', !JSON.stringify(row).includes(plain));
  check('plan is bound to pro, unused, active', row?.planId === pro!.id && row.active === true && row.usedAt === null);
  check('no subscription exists for org A yet', (await db.select().from(subscriptions).where(eq(subscriptions.organizationId, orgA!.id))).length === 0);

  const bad1 = await createActivationCodes(staff!.id, { planCode: 'enterprise' });
  check('enterprise refused at creation', bad1.ok === false && bad1.error === 'plan_not_allowed', bad1);
  const bad2 = await createActivationCodes(staff!.id, { planCode: 'trial' });
  check('trial refused at creation', bad2.ok === false && bad2.error === 'plan_not_allowed', bad2);
  const bad3 = await createActivationCodes(staff!.id, { planCode: 'pro', count: 0 });
  check('count 0 refused', bad3.ok === false && bad3.error === 'validation', bad3);
  const bad4 = await createActivationCodes(staff!.id, { planCode: 'max', count: 21 });
  check('count 21 refused', bad4.ok === false && bad4.error === 'validation', bad4);
  const batch = await createActivationCodes(staff!.id, { planCode: 'max', count: 2 });
  check('batch of 2 max codes', batch.ok === true && batch.codes?.length === 2 && batch.codes.every((c) => /^ZN-MAX-/.test(c.code)), batch);
  // clean the batch's second copy out of the rest of the flow: void both unused.
  if (batch.ok) {
    for (const c of batch.codes!) await setActivationCodeActive(staff!.id, c.id, false);
  }

  const list = await listActivationCodes();
  const listed = list.find((c) => c.id === codeId);
  check('list shows hint/status, not the plaintext or hash', listed?.hint === hintFor(normalizeCode(plain)) && listed.status === 'unused' && !JSON.stringify(listed).includes(plain));
  check('list never contains "code_hash" key', !JSON.stringify(list).includes('code_hash'));

  console.log('\n2. redemption — the month starts NOW and lasts one month');
  const t0 = new Date();
  const r1 = await redeemActivationCode(userA!.id, orgA!.id, plain);
  const t1 = new Date();
  check('redemption ok', r1.ok === true, r1);
  check('plan is Zaino Pro', r1.planCode === 'pro' && r1.planName === 'Zaino Pro', { p: r1.planCode, n: r1.planName });

  const subsA = await db.select().from(subscriptions).where(eq(subscriptions.organizationId, orgA!.id));
  const s = subsA[0];
  check('exactly ONE subscription row', subsA.length === 1, subsA.length);
  check('status active, plan pro, one-month window from now', s?.status === 'active' && s?.planId === pro!.id);
  const start = s!.currentPeriodStart!.getTime();
  const end = s!.currentPeriodEnd!.getTime();
  const expected = periodFromRedemption(new Date(start)).end.getTime();
  check('period starts at redemption (within the call window)', start >= t0.getTime() - 2000 && start <= t1.getTime() + 2000, { start });
  check('period ends one month later (clamped)', end === expected, { end: new Date(end).toISOString(), expected: new Date(expected).toISOString() });
  check('cancelAtPeriodEnd false, trialEnd null, dailyQuota false', s?.cancelAtPeriodEnd === false && s?.trialEnd === null && s?.dailyQuota === false);

  const codeAfter = (await db.select().from(activationCodes).where(eq(activationCodes.id, codeId)))[0];
  check('code is marked used, by org A and user A', codeAfter?.usedAt !== null && codeAfter?.usedByOrganizationId === orgA!.id && codeAfter?.usedByUserId === userA!.id);
  check('code records the period it opened', codeAfter?.periodStart?.getTime() === start && codeAfter?.periodEnd?.getTime() === end);

  const ent = (await pg`SELECT status::text AS status, plan_code FROM entitlements WHERE organization_id = ${orgA!.id}::uuid`) as unknown as { status: string; plan_code: string }[];
  check('entitlement synced to pro', ent[0]?.status === 'synced' && ent[0]?.plan_code === 'pro', ent);

  const auditRows = await db.select().from(auditLog).where(and(eq(auditLog.organizationId, orgA!.id), eq(auditLog.action, 'subscription.admin_granted')));
  const audit = auditRows[0];
  check('audit row subscription.admin_granted with via=activation_code and codeId', auditRows.length === 1 && (audit?.after as Record<string, unknown> | null)?.via === 'activation_code' && (audit?.after as Record<string, unknown> | null)?.codeId === codeId, audit?.after);
  check('audit actor is the customer user, before had no plan', audit?.actorId === userA!.id && (audit?.before as { planCode?: unknown } | null)?.planCode === null);

  console.log('\n3. the code is single-use — a second org is refused, no side effect');
  const r2 = await redeemActivationCode(userB!.id, orgB!.id, plain);
  check('second redemption refused code_used', r2.ok === false && r2.error === 'code_used', r2);
  const subsB = await db.select().from(subscriptions).where(eq(subscriptions.organizationId, orgB!.id));
  check('org B has NO subscription', subsB.length === 0, subsB.length);

  console.log('\n4. a paid month still running — refused WITHOUT burning the next code');
  const second = await createActivationCodes(staff!.id, { planCode: 'max' });
  const maxCode = second.ok ? second.codes![0]! : null;
  const r3 = await redeemActivationCode(userA!.id, orgA!.id, maxCode!.code);
  check('active plan refused active_plan', r3.ok === false && r3.error === 'active_plan', r3);
  const stillUnused = (await db.select().from(activationCodes).where(eq(activationCodes.id, maxCode!.id)))[0];
  check('the refused code is still unused', stillUnused?.usedAt === null && stillUnused?.usedByOrganizationId === null);

  console.log('\n5. the month has ended — the SAME code opens the next month on the SAME row');
  // Force org A's period into the past (active with a past end = lapsed between ticks).
  const lapsedEnd = new Date(Date.now() - 60_000);
  await db
    .update(subscriptions)
    .set({ currentPeriodEnd: lapsedEnd })
    .where(eq(subscriptions.id, s!.id));
  const r4 = await redeemActivationCode(userA!.id, orgA!.id, maxCode!.code);
  check('max code accepted once the pro month has ended', r4.ok === true && r4.planCode === 'max', r4);
  const subsA2 = await db.select().from(subscriptions).where(eq(subscriptions.organizationId, orgA!.id));
  check('STILL exactly one row, same id, now on max', subsA2.length === 1 && subsA2[0]!.id === s!.id && subsA2[0]!.planId === max!.id && subsA2[0]!.status === 'active', subsA2.map((x) => ({ id: x.id, plan: x.planId })));
  check('the new window starts now, not at the old end', subsA2[0]!.currentPeriodStart!.getTime() > lapsedEnd.getTime());

  console.log('\n6. void, assignment, invalid');
  const third = await createActivationCodes(staff!.id, { planCode: 'pro' });
  const thirdCode = third.ok ? third.codes![0]! : null;
  const voided = await setActivationCodeActive(staff!.id, thirdCode!.id, false);
  check('void an unused code ok', voided.ok === true, voided);
  const rVoid = await redeemActivationCode(userB!.id, orgB!.id, thirdCode!.code);
  check('voided code refused code_void', rVoid.ok === false && rVoid.error === 'code_void', rVoid);
  const voidAgain = await setActivationCodeActive(staff!.id, thirdCode!.id, false);
  check('voiding twice reports conflict', voidAgain.ok === false && voidAgain.error === 'conflict', voidAgain);
  const reactivate = await setActivationCodeActive(staff!.id, thirdCode!.id, true);
  check('reactivate ok (still unused)', reactivate.ok === true, reactivate);
  const voidAfterUse = await setActivationCodeActive(staff!.id, maxCode!.id, false);
  check('a redeemed code cannot be voided (already_used)', voidAfterUse.ok === false && voidAfterUse.error === 'already_used', voidAfterUse);
  const rVoidAfter = await redeemActivationCode(userB!.id, orgB!.id, thirdCode!.code);
  // thirdCode is now active again, and org B has no subscription → ok.
  check('reactivated code works for org B', rVoidAfter.ok === true && rVoidAfter.planCode === 'pro', rVoidAfter);

  const assigned = await createActivationCodes(staff!.id, { planCode: 'pro', assignOrganizationId: orgA!.id });
  const assignedCode = assigned.ok ? assigned.codes![0]! : null;
  const rAssign = await redeemActivationCode(userB!.id, orgB!.id, assignedCode!.code);
  check('code reserved for org A refused to org B (assigned_other)', rAssign.ok === false && rAssign.error === 'assigned_other', rAssign);

  const rInvalid = await redeemActivationCode(userA!.id, orgA!.id, 'ZN-PRO-AAAA-BBBB');
  check('unknown code refused invalid_code', rInvalid.ok === false && rInvalid.error === 'invalid_code', rInvalid);

  console.log('\n7. concurrent redemption of one code — exactly one winner');
  const race = await createActivationCodes(staff!.id, { planCode: 'pro' });
  const raceCode = race.ok ? race.codes![0]! : null;
  // Two DIFFERENT orgs racing. Make org B's month over first so whichever wins
  // sees an eligible org (both have: A is active → would be active_plan, so we
  // race two brand-new orgs instead).
  const [orgC] = await db.insert(organizations).values({ slug: `${TAG}-c`, name: 'Smoke Acode C' }).returning({ id: organizations.id });
  const [orgD] = await db.insert(organizations).values({ slug: `${TAG}-d`, name: 'Smoke Acode D' }).returning({ id: organizations.id });
  const raceResults = await Promise.all([
    redeemActivationCode(userA!.id, orgC!.id, raceCode!.code),
    redeemActivationCode(userB!.id, orgD!.id, raceCode!.code),
  ]);
  const wonCount = raceResults.filter((r) => r.ok).length;
  check('exactly one of two concurrent redemptions succeeds', wonCount === 1, raceResults);
  const raceRows = await db.select().from(activationCodes).where(eq(activationCodes.id, raceCode!.id));
  check('exactly one redemption row (used_once)', raceRows.length === 1 && raceRows[0]!.usedAt !== null);
  const raceSubs = await db.select().from(subscriptions).where(sql`organization_id IN (${orgC!.id}::uuid, ${orgD!.id}::uuid)`);
  check('exactly ONE of the two orgs got a subscription', raceSubs.length === 1, raceSubs.length);
  check('the losing org got code_used', raceResults.some((r) => r.ok === false && r.error === 'code_used'), raceResults);

  console.log('\n8. admin reads, payments rail, invoice scan');
  const redemptions = await activationCodeRedemptions(codeId);
  check('redemptions for the first code: one row, org A, user A email', redemptions.length === 1 && redemptions[0]!.organizationId === orgA!.id && redemptions[0]!.userEmail === `${TAG}-a@example.test`, redemptions);

  const history = await listCardPaymentHistory({ organizationId: orgA!.id, limit: 50 });
  const railRows = history.filter((h) => h.rail === 'activation_code');
  check('payments history reports rail activation_code for org A', railRows.length >= 1, history.map((h) => h.rail));
  check('no amount is invented (history has no amount field on rows)', !('amount' in (history[0] ?? {})));

  const scan = (await pg`
    SELECT a.id::text AS id, a.after->>'planCode' AS plan_code
      FROM audit_log a
      JOIN organizations o ON o.id = a.organization_id
      JOIN subscriptions s ON s.organization_id = a.organization_id
      JOIN plans pl ON pl.id = s.plan_id
     WHERE a.action IN ('subscription.subscription.activated','subscription.admin_granted')
       AND a.after->>'planCode' IS NOT NULL
       AND a.organization_id = ${orgA!.id}::uuid
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.activation_event_id = a.id::text)
  `) as unknown as { id: string; plan_code: string }[];
  check('the invoice activation scan finds the code activation(s)', scan.length >= 2, scan);

  console.log('\n9. invoice issued, PDF compiled, activation-code details, emailed once');
  // Never send real mail from a smoke test: force the log transport before
  // importing the sender (lib/email selects its transport at module load).
  process.env.EMAIL_TRANSPORT = 'log';
  const { issueInvoices, buildPendingInvoices, invoicePdf } = await import('@/lib/invoices/data');
  const { sendPendingInvoiceEmails } = await import('@/lib/invoices/email');
  const { invoiceEmailFor } = await import('@/lib/invoices/email-message');
  const { formatMillimes } = await import('@/lib/invoices/format');

  // Background invoices first: on a shared database the 15-minute job may
  // have issued historical rows the moment this script started, so the
  // counter is global and the limit counts rows. One row at a time keeps
  // this assertion scoped to org B's activation (paymentId filter).
  const auditB = await db
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(and(eq(auditLog.organizationId, orgB!.id), eq(auditLog.action, 'subscription.admin_granted')));
  check('org B has one activation audit row for the reactivated code', auditB.length === 1, auditB);
  const issuedB = await issueInvoices(1, String(auditB[0]!.id));
  check('issueInvoices(1, auditId) issues exactly one invoice', issuedB.issued === 1 && issuedB.ids.length === 1 && Boolean(issuedB.numbers[0]?.startsWith('ZA-')), issuedB);
  const invB = (await pg`
    SELECT id::text, number, organization_id::text, activation_event_id, plan_code, total_millimes,
           document, pdf IS NOT NULL AS has_pdf, emailed_at, status
      FROM invoices WHERE id = ${issuedB.ids[0]!}::uuid
  `) as unknown as {
    id: string;
    number: string;
    organization_id: string;
    activation_event_id: string;
    plan_code: string;
    total_millimes: number;
    document: Record<string, any>;
    has_pdf: boolean;
    emailed_at: Date | string | null;
    status: string;
  }[];
  const rowB = invB[0];
  check('invoice row joins the activation event (text) and org B', rowB?.organization_id === orgB!.id && rowB?.activation_event_id === String(auditB[0]!.id) && rowB?.plan_code === 'pro', rowB);
  check('document payment says activation code, not carte bancaire',
    rowB?.document.payment?.method === "code d'activation (WhatsApp)" &&
      rowB?.document.payment?.rail === 'activation_code' &&
      /^Code ZN-PRO-\*\*\*\*-[A-Z2-9]{4}$/.test(String(rowB?.document.payment?.reference)) &&
      !JSON.stringify(rowB?.document).includes('carte bancaire'),
    rowB?.document.payment);
  check('document line names the plan and the activation code', /^Abonnement Zaino Pro — code d'activation$/.test(rowB?.document.lines?.[0]?.description ?? ''), rowB?.document.lines);
  check('document reference is the code hint from the stored code row (plaintext never stored)',
    !JSON.stringify(rowB?.document).includes(plain) &&
      String(rowB?.document.payment?.reference).endsWith(thirdCode!.code.slice(-4)),
    { ref: rowB?.document.payment?.reference, hint: thirdCode!.code.slice(-4) });
  const expectedTotal = Number(pro!.priceTndMillimes ?? Math.round(pro!.priceCents * 3.1));
  check('document total = plan list price (pro), paid at redemption time',
    rowB?.total_millimes === expectedTotal && rowB?.document.totalMillimes === expectedTotal,
    { total: rowB?.total_millimes, expectedTotal });
  check('issueInvoices is idempotent — the same activation is not issued twice', (await issueInvoices(1, String(auditB[0]!.id))).issued === 0);

  // Compile the PDF for this one invoice (tectonic is in the jobs image; the
  // script requires it as the job does).
  const builtB = await buildPendingInvoices(5, issuedB.ids[0]!);
  check('buildPendingInvoices compiles the PDF', builtB.built === 1 && builtB.failed === 0, builtB);
  const pdfRow = await invoicePdf(orgB!.id, issuedB.ids[0]!);
  check('the stored PDF begins with %PDF and is a real document', pdfRow?.pdf != null && pdfRow.pdf.length > 10_000 && pdfRow.pdf.subarray(0, 4).toString('latin1') === '%PDF', { bytes: pdfRow?.pdf?.length });
  const hashRow = (await pg`SELECT pdf_sha256 FROM invoices WHERE id = ${issuedB.ids[0]!}::uuid`) as unknown as { pdf_sha256: string }[];
  check('the stored PDF has its sha256 stored', hashRow[0]?.pdf_sha256?.length === 64);

  // The email content is derived from the frozen document.
  const email = invoiceEmailFor(rowB!.document as never);
  check('invoice email: subject names the invoice number', email.subject.includes(rowB!.number), email.subject);
  check('invoice email body carries number, plan, period, total, code method and reference',
    email.text.includes(rowB!.number) &&
      email.text.includes('Abonnement Zaino Pro') &&
      email.text.includes('Période :') &&
      email.text.includes(formatMillimes(rowB!.total_millimes)) &&
      email.text.includes("Moyen de paiement : code d'activation (WhatsApp)") &&
      email.text.includes(String(rowB!.document.payment.reference)) &&
      !email.text.includes('carte bancaire') &&
      email.html.includes(rowB!.number) &&
      email.html.includes('cid:zaino-logo'),
    email.text);
  check('the plaintext code is absent from the email text and HTML', !email.text.includes(plain) && !email.html.includes(plain));

  const sentB = await sendPendingInvoiceEmails(5);
  check('sendPendingInvoiceEmails claims and sends the activation-code invoice', sentB.sent >= 1 && sentB.failed === 0, sentB);
  const afterSend = (await pg`
    SELECT emailed_at, email_message_id, email_attempts, email_last_error FROM invoices
     WHERE id = ${issuedB.ids[0]!}::uuid
  `) as unknown as { emailed_at: Date | string | null; email_message_id: string | null; email_attempts: number; email_last_error: string | null }[];
  check('invoice is stamped emailed_at, attempts=1, no error', afterSend[0]?.emailed_at != null && afterSend[0]?.email_attempts === 1 && afterSend[0]?.email_last_error === null, afterSend);

  // A second job pass must not touch a mailed invoice: the row is out of the
  // queue (`emailed_at IS NULL` is the claim predicate).
  await sendPendingInvoiceEmails(1);
  const afterSecond = (await pg`
    SELECT emailed_at, email_attempts FROM invoices WHERE id = ${issuedB.ids[0]!}::uuid
  `) as unknown as { emailed_at: Date | string; email_attempts: number }[];
  check('a mailed invoice is never claimed again: emailed_at unchanged, attempts stays 1',
    afterSecond[0]?.email_attempts === 1 && new Date(afterSecond[0]!.emailed_at).getTime() === new Date(afterSend[0]!.emailed_at!).getTime(),
    { first: afterSend[0]?.emailed_at, second: afterSecond[0]?.emailed_at, attempts: afterSecond[0]?.email_attempts });

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`);
  await cleanup();
  fake?.kill();
  process.exit(failures === 0 ? 0 : 1);
}

/**
 * Make sure the agentgateway admin API answers. When the real gateway is up
 * (compose) this returns null and leaves it alone; otherwise it spawns the
 * minimal fake on the configured admin base so the DB half of sync runs.
 */
async function ensureAdminApi(): Promise<ReturnType<typeof spawn> | null> {
  const base = process.env.AGENTGATEWAY_ADMIN_BASE ?? 'http://127.0.0.1:15000';
  try {
    const res = await fetch(`${base}/api/config/resources/llm.apiKey`);
    if (res.ok) return null;
  } catch {
    /* fall through to spawn */
  }
  const port = new URL(base).port || '15000';
  const child = spawn(process.execPath, [new URL('./fake-agentgateway-admin.mjs', import.meta.url).pathname, port], {
    stdio: 'ignore',
    detached: false,
  });
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try {
      const res = await fetch(`${base}/api/config/resources/llm.apiKey`);
      if (res.ok) return child;
    } catch {
      /* retry */
    }
  }
  throw new Error(`fake agentgateway admin did not start on ${base}`);
}

main().catch(async (err) => {
  console.error(err);
  try {
    await cleanup();
  } catch {
    /* best effort */
  }
  process.exit(1);
});

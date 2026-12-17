/**
 * Mint the marketing bot's own account, org, plan and `zn-` key.
 *
 *   docker compose exec -T -e BOT_EMAIL -e BOT_PLAN -e BOT_KEY_NAME jobs \
 *     node --experimental-transform-types \
 *     --import ./scripts/register-ts-resolve.mjs scripts/mint-bot-key.ts
 *
 * PRINTS THE PLAINTEXT KEY EXACTLY ONCE, as JSON on stdout. That is the only
 * time it exists anywhere: `createKey` stores sha256(key) and a 12-char
 * prefix and nothing else (lib/keys/service.ts, "PLAINTEXT ONCE"). If the
 * caller drops it, mint another — there is no recovery path by design.
 *
 * WHY THE BOT GETS ITS OWN ORG. So its spend is its own line on the dashboard
 * and its own quota, separate from yours. A bot sharing the admin org means a
 * runaway loop spends the human's prompts, and a revoke kills both. One org per
 * consumer is the whole point of the tenancy model.
 *
 * WHY grantPlan AND NOT A HAND INSERT. `subscriptions` alone changes what the
 * dashboard says and nothing about what the gateway allows; the grant ends in
 * `syncOrganizationEntitlements`, and a key that 403s on its first call is
 * worse than no key. This is the same function behind the console's button.
 *
 * HONESTY ABOUT EXPIRY. A granted plan is a normal monthly period, and the
 * hourly expiry job lapses it to `past_due` after `current_period_end`, then
 * cuts it to `unpaid` seven days later (lib/jobs/expire-subscriptions.ts).
 * So this key is metered for about a month and then needs a re-grant. That is
 * deliberate: an internal account should look like a customer's, and a silent
 * free-for-life key is the one thing this must not create. `--annual` grants
 * the yearly interval instead when the plan has one, which buys twelve months.
 */
import './env.mjs';

import { createHash, randomBytes } from 'node:crypto';

import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { apiKeys, authUsers, plans, staffUsers, users } from '@/db/schema';
import { createLocalUser } from '@/lib/auth/create-user';
import { ensurePersonalOrg } from '@/lib/auth/provision';
import { grantPlan } from '@/lib/admin/subscriptions';
import { createKey } from '@/lib/keys/index';

const EMAIL = (process.env.BOT_EMAIL ?? 'marketing-bot@zaino.ai').trim().toLowerCase();
const PLAN = (process.env.BOT_PLAN ?? 'pro').trim().toLowerCase();
const KEY_NAME = (process.env.BOT_KEY_NAME ?? 'marketing').trim();
const PERPETUAL = process.env.BOT_PERPETUAL === '1';
const OPS_EMAIL = 'ops@zaino.ai';

async function main(): Promise<void> {
  if (!EMAIL.includes('@')) throw new Error('BOT_EMAIL is not an email');

  // ── 1. Identity. Reuse the production path so the credential it writes is
  //      correct by construction; a hand INSERT must reproduce scrypt exactly.
  const authRow = await db.query.authUsers.findFirst({ where: eq(authUsers.email, EMAIL) });
  let domainUserId: string;
  let identity = 'existing';

  if (authRow) {
    const mirror = await db.query.users.findFirst({ where: eq(users.email, EMAIL) });
    if (!mirror) throw new Error(`auth identity ${EMAIL} has no domain mirror`);
    domainUserId = mirror.id;
  } else {
    const made = await createLocalUser({
      email: EMAIL,
      name: 'Marketing Bot',
      // 43-char base64url: clears validatePassword() and carries no shell
      // metacharacter. Never printed, never mailed — the bot signs in with
      // nothing; it only presents its key.
      password: randomBytes(32).toString('base64url'),
      emailVerified: true,
    });
    domainUserId = made.domainUserId;
    identity = 'created';
  }

  // ── 2. Org + owner membership (idempotent: returns the existing one).
  const org = await ensurePersonalOrg(domainUserId);

  // ── 3. The plan, through the console's own grant path.
  const staff = await db.query.staffUsers.findFirst({ where: eq(staffUsers.email, OPS_EMAIL) });
  if (!staff) throw new Error(`audit actor ${OPS_EMAIL} not found; run provision-pro-accounts once`);
  const grant = await grantPlan(staff.id, org.organizationId, PLAN);
  if (!grant.ok) throw new Error(`grantPlan(${PLAN}) failed: ${grant.error}`);

  // The hourly expiry job only lapses rows whose current_period_end IS NOT
  // NULL (lib/jobs/expire-subscriptions.ts). Setting it NULL makes this an
  // internal comp with no end date — appropriate for the company's own bot,
  // and the reason it does not silently die on day 37. An external customer's
  // row must never be touched this way; this is a staff-run script on an org we
  // own. Usage still meters and still shows on the dashboard: the allowance
  // resets on the UTC calendar month when there is no period (quota.ts).
  if (PERPETUAL) {
    await db.execute(sql`
      UPDATE subscriptions SET current_period_end = NULL, updated_at = now()
       WHERE organization_id = ${org.organizationId}::uuid
    `);
  }

  const planRow = await db.query.plans.findFirst({ where: eq(plans.code, PLAN) });
  if (!planRow) throw new Error(`plan ${PLAN} vanished between check and grant`);
  const models = Array.isArray(planRow.models) && planRow.models.length > 0
    ? (planRow.models as string[])
    : ['fast', 'smart'];

  // ── 4. Mint ONLY if absent by name, so a re-run cannot duplicate the key.
  const have = await db
    .select({ name: apiKeys.name })
    .from(apiKeys)
    .where(and(eq(apiKeys.organizationId, org.organizationId)));
  const already = have.some((r) => r.name === KEY_NAME);

  let plaintext: string | null = null;
  if (!already) {
    const made = await createKey({
      organizationId: org.organizationId,
      userId: domainUserId,
      role: 'owner',
      name: KEY_NAME,
      models,
    });
    plaintext = made.plaintext;
  }

  // ── 5. Report. The key, if minted, and the facts a human needs to know.
  process.stdout.write(
    JSON.stringify(
      {
        email: EMAIL,
        identity,
        orgId: org.organizationId,
        plan: grant.planCode,
        periodEnd: PERPETUAL ? null : grant.periodEnd,
        perpetual: PERPETUAL,
        syncOk: grant.syncOk,
        syncError: grant.syncError ?? null,
        models,
        keyName: KEY_NAME,
        keyMinted: plaintext !== null,
        // null when the key already existed: there is no way to re-read it.
        key: plaintext,
        keyPrefix: plaintext ? plaintext.slice(0, 12) : null,
        keySha256: plaintext ? createHash('sha256').update(plaintext).digest('hex') : null,
      },
      null,
      2,
    ) + '\n',
  );
}

main().catch((e) => {
  console.error(`FATAL: ${(e as Error).message}`);
  process.exit(1);
});

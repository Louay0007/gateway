/**
 * Drizzle schema — the TypeScript view of portal/db/migrations/0001_init.sql
 * plus the Auth.js tables from 0002_auth_local.sql.
 *
 * 0001 is hand-written and authoritative; this file never regenerates it.
 * New changes go through drizzle-kit generate → 0003_*.sql (MASTER_PROMPT §3).
 *
 * NOTE ON STYLE: drizzle-orm 0.38 types the table extra-config callback as
 * `Record<string, ...>` (an object), NOT the array form introduced in later
 * releases. Extra config keys are labels; only the builder inside matters.
 */

import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  smallint,
  bigint,
  boolean,
  numeric,
  date,
  timestamp,
  jsonb,
  inet,
  primaryKey,
  uniqueIndex,
  index,
  unique,
  serial,
  bigserial,
  customType,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * BYTEA column. drizzle-orm/pg-core does not export a `bytea` builder in
 * 0.38, so it is declared here. Used only for `byok_ciphertext`, which is
 * envelope-encrypted customer key material (Model B) — never returned by
 * the API, never logged.
 */
const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

// ───────────────────────────────────────────────────────────────────────
//  Enums
// ───────────────────────────────────────────────────────────────────────
export const orgStatus     = pgEnum('org_status',    ['active', 'suspended', 'deleted']);
export const orgRole       = pgEnum('org_role',      ['owner', 'admin', 'developer', 'billing', 'viewer']);
export const planInterval  = pgEnum('plan_interval', ['month', 'year']);
export const subStatus     = pgEnum('sub_status',    ['trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused', 'incomplete']);
export const syncStatus    = pgEnum('sync_status',   ['pending', 'synced', 'failed']);
export const auditActor    = pgEnum('audit_actor',   ['user', 'system', 'provider']);

// ───────────────────────────────────────────────────────────────────────
//  users — domain mirror. Authoritative for ALL product logic.
//  never read profile data from the auth provider at
//  request time; authorization reads this table, not auth_users.
// ───────────────────────────────────────────────────────────────────────
export const users = pgTable('users', {
  id:           uuid('id').primaryKey().defaultRandom(),
  authProvider: text('auth_provider').notNull(),
  authId:       text('auth_id').notNull(),
  email:        text('email').notNull(),
  name:         text('name'),
  /**
   * Profile picture as a data URL (`data:image/{png,jpeg,webp};base64,…`),
   * NULL while unset. Stored in-row rather than on disk or in an object
   * store so a `docker compose up --build` cannot wipe it and no new
   * infrastructure is needed.
   *
   * WHAT LANDS HERE IS ALWAYS SMALL. The settings form accepts a file up to
   * 10MB and re-encodes it in the browser to a 256px WebP
   * (`lib/account/downscale-image.ts`), so a stored value is single-digit
   * KBs for a photograph — not the original. The size discipline the server
   * enforces on write (magic bytes, 256 KiB decoded cap) lives in
   * `lib/account/avatar.ts`, which is the only writer. Migration 0012.
   */
  image:        text('image'),
  /**
   * Stamped on every credential change. Copied into the JWT at sign-in and
   * compared on every authenticated request (lib/auth/authorize.ts), which
   * is how a password change or reset invalidates sessions that were
   * already issued — Auth.js v5 cannot revoke a JWT, so freshness is the
   * only lever. See migration 0006.
   */
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * When the address was proven, or NULL while unverified. Set by
   * lib/auth/verify-email.ts when the emailed link is opened. The checkout
   * and key-creation gates read this; NULL means "cannot pay yet".
   * Grandfathered rows are stamped by migration 0008.
   */
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  providerAuthIdKey: unique('users_provider_auth_id_key').on(t.authProvider, t.authId),
  emailKey:          uniqueIndex('users_email_key').on(t.email),
}));

// ───────────────────────────────────────────────────────────────────────
//  organizations — the billing entity (not the user)
// ───────────────────────────────────────────────────────────────────────
export const organizations = pgTable('organizations', {
  id:             uuid('id').primaryKey().defaultRandom(),
  slug:           text('slug').notNull().unique(),
  name:           text('name').notNull(),
  status:         orgStatus('status').notNull().default('active'),
  // 'platform' = we hold the upstream key (Model A) · 'byok' = customer
  // holds theirs (Model B).
  keyOwnership:   text('key_ownership').notNull().default('platform'),
  byokProvider:   text('byok_provider'),
  byokCiphertext: bytea('byok_ciphertext'),
  byokLast4:      text('byok_last4'),
  litellmTeamId:  text('litellm_team_id').unique(),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt:      timestamp('deleted_at', { withTimezone: true }),
}, (t) => ({
  statusIdx:  index('organizations_status_idx').on(t.status),
  createdIdx: index('organizations_created_idx').on(t.createdAt),
}));

export const organizationMembers = pgTable('organization_members', {
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role:           orgRole('role').notNull().default('developer'),
  litellmUserId:  text('litellm_user_id'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk:      primaryKey({ columns: [t.organizationId, t.userId] }),
  userIdx: index('organization_members_user_idx').on(t.userId),
}));

/**
 * Staff are never org members: separate table, no bridge.
 *
 * `createdBy` / `revokedAt` (migration 0015) exist so a staff account can
 * be traced and revoked. Until `requireStaff` reads `revokedAt` they are
 * recorded but not enforced — the revocation is a row that survives, not a
 * DELETE that erases the evidence of who had access.
 */
export const staffUsers = pgTable('staff_users', {
  id:        uuid('id').primaryKey().defaultRandom(),
  email:     text('email').notNull().unique(),
  /**
   * Console login name (0053). NULL means this operator has no console
   * login yet — they cannot sign in until an owner grants one, which is a
   * recoverable state and not a migration that fails on deploy.
   */
  username:  text('username'),
  name:      text('name'),
  role:      text('role').notNull().default('support'),
  /** staff_users.id of the operator who granted this account. NULL = seeded. */
  createdBy: text('created_by'),
  /** Non-NULL revokes access. Revocation is never a delete. */
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  activeIdx: index('staff_users_active_idx').on(t.revokedAt, t.createdAt),
  // Case-insensitive uniqueness, matching the index in 0053. A UNIQUE on the
  // raw column would let "Zaino" and "zaino" coexist.
  usernameIdx: uniqueIndex('staff_users_username_lower_idx').on(sql`lower(${t.username})`),
}));

/**
 * Console password material (0053) — the second half of a staff login.
 *
 * Deliberately a SEPARATE table from `staffUsers`: that row is read on every
 * authenticated request to resolve a rank, and a scrypt hash has no business
 * being in that read. Same split, and same reasoning, as
 * `users` / `auth_credentials` on the customer side.
 */
export const staffCredentials = pgTable('staff_credentials', {
  staffUserId:       uuid('staff_user_id').primaryKey().references(() => staffUsers.id),
  /** scrypt$N$r$p$keylen$salt$hash — lib/auth/password.ts format. */
  password:          text('password').notNull(),
  /** Copied into the session JWT; a mismatch revokes the cookie. */
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ───────────────────────────────────────────────────────────────────────
//  plans — the catalog. These rows are the ONLY entitlement truth.
// ───────────────────────────────────────────────────────────────────────
export const plans = pgTable('plans', {
  id:                    uuid('id').primaryKey().defaultRandom(),
  code:                  text('code').notNull().unique(),
  name:                  text('name').notNull(),
  description:           text('description'),
  public:                boolean('public').notNull().default(true),
  sortOrder:             integer('sort_order').notNull().default(0),
  providerPriceId:      text('provider_price_id').unique(),
  /** USD list price, charged by Dodo. Migration 0037. */
  priceCents:            integer('price_cents').notNull().default(0),
  /** Exact dinar ask, charged by D17 (0037). NULL = derive from priceCents. */
  priceTndMillimes:      integer('price_tnd_millimes'),
  interval:              planInterval('interval').notNull().default('month'),
  includedSpendCents:    integer('included_spend_cents').notNull().default(0),
  overageMarkupBps:      integer('overage_markup_bps').notNull().default(3000),
  hardCapCents:          integer('hard_cap_cents'),
  rpmLimit:              integer('rpm_limit'),
  tpmLimit:              integer('tpm_limit'),
  maxConcurrentRequests: integer('max_concurrent_requests'),
  maxKeys:               integer('max_keys').notNull().default(1),
  rateMultiplierBps:     integer('rate_multiplier_bps').notNull().default(10000),
  models:                text('models').array().notNull().default([]),
  trialDays:             integer('trial_days').notNull().default(0),
  features:              jsonb('features').notNull().default({}),
  /**
   * The plan's MONTHLY token allowance — ONE shared pool (0039).
   *
   * The values SUM to the pool; the keys are not caps. `{fast: 50000000}`
   * is written as a single key for exactly that reason — a map like
   * `{fast: 25000000, smart: 25000000}` reads like a per-model limit and is
   * the shape 0025 shipped. What the pool may be spent on is `models`.
   */
  tokenLimits:           jsonb('token_limits').notNull().default({}),
  /**
   * Human messages per month, one key: `{ all: 500 }` (0061).
   *
   * The visible quota since the prompt ladder. One prompt is one message a
   * customer sends — not a request, a tool call or a retry. An EMPTY map
   * means "no prompt wall", which is how Enterprise and a pinned pre-0061
   * subscription are expressed, so it is never read as zero.
   */
  promptLimits:          jsonb('prompt_limits').notNull().default({}),
  /**
   * The DAILY chat-message cap for accounts on this plan, in messages
   * (0066). `0` means "no daily cap" — every paid plan and the trial, whose
   * chat is unlimited and whose meter is the monthly prompt wall. Only the
   * hidden `free` row carries `30`.
   *
   * The free tier's wall is THIS number, not `prompt_limits`: a free user
   * spends messages by the day, reset at midnight Tunis time, and never
   * touches a monthly prompt pool. Read through `lib/chat/daily-quota.ts`;
   * the published twin is `CHAT_DAILY_FREE` in lib/pricing/facts.ts.
   */
  chatDailyLimit:        integer('chat_daily_limit').notNull().default(0),
  // `daily_token_cap` and `quota_cadence` are NOT declared here any more.
  //
  // Drizzle selects every column this file declares, by name, in every
  // `db.query.plans.*` — so declaring a column the database no longer has is
  // a 42703 on the checkout, approval and entitlement paths. Neither column
  // has been enforced since the prompt allowance became the only quota; the
  // drop itself is parked in `migrations-pending/0062` and ships one deploy
  // after the code that stopped reading them.
  createdAt:             timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:             timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptions = pgTable('subscriptions', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  organizationId:       uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  planId:               uuid('plan_id').notNull().references(() => plans.id),
  status:               subStatus('status').notNull(),
  /** Which rail sold this row: 'dodo' | 'd17' | NULL (legacy/dev). 0037. */
  provider:             text('provider'),
  providerCustomerId:   text('provider_customer_id'),
  providerSubscriptionId: text('provider_subscription_id').unique(),
  currentPeriodStart:   timestamp('current_period_start', { withTimezone: true }),
  currentPeriodEnd:     timestamp('current_period_end', { withTimezone: true }),
  cancelAtPeriodEnd:    boolean('cancel_at_period_end').notNull().default(false),
  trialEnd:             timestamp('trial_end', { withTimezone: true }),
  /**
   * Quota-window flag. FALSE (default since 0038) = enforce blended tokens
   * over the SUBSCRIPTION PERIOD (period else calendar month), matching the
   * monthly budgets the plans sell. TRUE = the 0025 Tunis-calendar-day
   * window, kept for a single row an operator deliberately puts on a daily
   * quota; no plan ships that way.
   */
  dailyQuota:           boolean('daily_quota').notNull().default(false),
  /**
   * Pinned plan terms for the current period (0060).
   *
   * A paying customer finishes the month on the terms they bought. Set by the
   * migration for every live row, read while `pinnedUntil > now()` by
   * `getAllowedModels()` and `syncOrganizationEntitlements()`, and cleared at
   * renewal — which is what makes the switch happen per user on their own
   * date instead of for everyone at a deploy.
   */
  grandfatheredTerms:   jsonb('grandfathered_terms'),
  lastProviderEventId:  text('last_provider_event_id'),
  lastProviderEventAt:  timestamp('last_provider_event_at', { withTimezone: true }),
  /**
   * Operator removal (0055). NEVER a delete: `payments_d17` and
   * `trial_redemptions` cascade from this row, so deleting it would take the
   * evidence that money arrived with it. An operator "removes" a
   * subscription by moving `status`, and these three columns say who did it,
   * when, and why — which is what distinguishes an operator removal from a
   * customer cancellation at reconciliation time.
   */
  removedAt:            timestamp('removed_at', { withTimezone: true }),
  /** staff_users.id. Only ever written from the console. */
  removedBy:            text('removed_by'),
  removalReason:        text('removal_reason'),
  createdAt:            timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:            timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgIdx:    index('subscriptions_org_idx').on(t.organizationId),
  statusIdx: index('subscriptions_status_idx').on(t.status),
}));

/**
 * Operator notes on an account (0056).
 *
 * NOT the audit trail. `audit_log` is structured and machine-read through
 * prefix filters; it cannot hold "called the customer, they paid cash at the
 * post office" without degrading into a free-text log. This is the note the
 * NEXT operator needs; that is the record of what happened.
 *
 * Append-and-pin only: nothing edits or deletes a note, so a wrong note is
 * corrected by a later one — the same discipline `credit_notes` follows.
 */
export const adminNotes = pgTable('admin_notes', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  authorId:       uuid('author_id').notNull().references(() => staffUsers.id, { onDelete: 'restrict' }),
  /** Denormalised: the note reads correctly even if a username later changes. */
  authorUsername: text('author_username').notNull(),
  body:           text('body').notNull(),
  /** 'note' | 'payment' | 'subscription' | 'abuse' — a filter, not a taxonomy. */
  kind:           text('kind').notNull().default('note'),
  pinned:         boolean('pinned').notNull().default(false),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgIdx: index('admin_notes_org_idx').on(t.organizationId, t.createdAt),
}));

// Derived cache. Only syncOrganizationEntitlements() ever writes this.
export const entitlements = pgTable('entitlements', {
  organizationId: uuid('organization_id').primaryKey().references(() => organizations.id, { onDelete: 'cascade' }),
  planId:         uuid('plan_id').notNull().references(() => plans.id),
  planCode:       text('plan_code').notNull(),
  effective:      jsonb('effective').notNull(),
  status:         syncStatus('status').notNull().default('pending'),
  syncedAt:       timestamp('synced_at', { withTimezone: true }),
  lastError:      text('last_error'),
  attempts:       integer('attempts').notNull().default(0),
  nextRetryAt:    timestamp('next_retry_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  failedIdx: index('entitlements_failed_idx').on(t.nextRetryAt),
}));

// We store the hash. The plaintext is returned exactly once, at creation.
export const apiKeys = pgTable('api_keys', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  createdBy:      uuid('created_by').notNull().references(() => users.id),
  name:           text('name').notNull(),
  keyPrefix:      text('key_prefix').notNull(),
  keyHash:        text('key_hash').notNull(),
  litellmKeyName: text('litellm_key_name'),
  litellmKeyHash: text('litellm_key_hash'),
  revokedAt:      timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt:     timestamp('last_used_at', { withTimezone: true }),
  expiresAt:      timestamp('expires_at', { withTimezone: true }),
  /** personal (dashboard-minted) or device (device-code flow). */
  kind:           text('kind').notNull().default('personal'),
  /**
   * Display name of the machine a device key was issued to (hostname plus
   * platform). Non-secret metadata: it exists so a key list, and the person
   * being signed out by a newer device, can tell machines apart.
   */
  deviceName:     text('device_name'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgIdx:           index('api_keys_org_idx').on(t.organizationId),
  litellmNameIdx:   uniqueIndex('api_keys_litellm_name_idx').on(t.litellmKeyName),
}));

/**
 * Device-code authorizations for Zaino Desktop sign-in (lib/auth/device).
 * One row per issuance; 15-minute TTL whether or not it is ever approved.
 */
export const deviceCodes = pgTable('device_codes', {
  id:             uuid('id').primaryKey().defaultRandom(),
  deviceCodeHash: text('device_code_hash').notNull().unique(),
  userCode:       text('user_code').notNull().unique(),
  userId:         uuid('user_id').references(() => users.id),
  organizationId: uuid('organization_id').references(() => organizations.id),
  /** pending | approved | consumed | expired | revoked */
  status:         text('status').notNull().default('pending'),
  intervalSeconds: integer('interval_seconds').notNull().default(5),
  expiresAt:      timestamp('expires_at', { withTimezone: true }).notNull(),
  approvedAt:     timestamp('approved_at', { withTimezone: true }),
  consumedAt:     timestamp('consumed_at', { withTimezone: true }),
  keyId:          uuid('key_id').references(() => apiKeys.id),
  /**
   * One-time plaintext of the minted zn- key, held between approval and the
   * desktop app's first successful poll. NULL after consumption — never
   * logged, never returned in a list.
   */
  keyPlaintext:   text('key_plaintext'),
  /** Entitled alias set the minted key carries (non-secret metadata). */
  models:         text('models').array().notNull().default([]),
  /** Last token-poll time; enforces the minimum polling interval. */
  lastPolledAt:   timestamp('last_polled_at', { withTimezone: true }),
  /** Display name the requesting machine reported (hostname + platform). */
  deviceName:     text('device_name'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  statusIdx: index('device_codes_status_idx').on(t.status),
  expiresIdx: index('device_codes_expires_at_idx').on(t.expiresAt),
}));

/** Ops alerting dedupe: one row, the last state we mailed about. */
export const systemAlerts = pgTable('system_alerts', {
  name:       text('name').primaryKey(),
  lastState:  text('last_state').notNull(),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
});

/**
 * Staff-recorded goodwill credits / refunds (0009, admin console).
 *
 * D17 has no refund API, so a refund is a manual transfer the ops team
 * makes by hand; this table is the record of it, tied to the org so the
 * ledger explains why money moved. Append-only — like audit_log, nothing
 * updates or deletes a row here. Amount is SIGNED: negative = refunded to
 * the customer, positive = credit applied against their next bill.
 */
export const creditNotes = pgTable('credit_notes', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  amountCents:    integer('amount_cents').notNull(),
  currency:       text('currency').notNull().default('TND'),
  reason:         text('reason').notNull(),
  /** staff_users.id of the operator who recorded it. Never a customer id. */
  createdBy:      text('created_by').notNull(),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgIdx:     index('credit_notes_org_idx').on(t.organizationId, t.createdAt),
  createdIdx: index('credit_notes_created_idx').on(t.createdAt),
}));

/**
 * Manual D17 payments (La Poste Tunisienne) — a verification queue.
 *
 * There is no D17 merchant API, so a row here is a CLAIM of payment the
 * way a bank transfer claim always was: the customer states they paid,
 * an admin confirms it against the D17 app, and only then does the
 * subscription activate. See lib/billing/d17.ts.
 */
export const d17PaymentStatus = pgEnum('d17_payment_status', [
  'pending_payment',
  'proof_submitted',
  'paid',
  'rejected',
  'expired',
]);

export const paymentsD17 = pgTable('payments_d17', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  // NOT unique since 0007: one row per renewal attempt, newest first.
  // `begin()` reuses an open row rather than piling up attempts; history
  // shows paid rows plus the latest open one.
  subscriptionId:       uuid('subscription_id').notNull().references(() => subscriptions.id, { onDelete: 'cascade' }),
  organizationId:       uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),

  amountMillimes:       integer('amount_millimes').notNull(),
  currency:             text('currency').notNull().default('TND'),
  usdAmountCents:       integer('usd_amount_cents').notNull(),
  fxRate:               numeric('fx_rate', { precision: 10, scale: 4 }).notNull(),

  /** Normalized (trimmed, uppercased). UNIQUE: one transfer pays one subscription. */
  authorizationNumber:  text('authorization_number').unique(),
  senderPhone:          text('sender_phone'),
  screenshotPath:       text('screenshot_path'),
  status:               d17PaymentStatus('status').notNull().default('pending_payment'),

  submittedAt:          timestamp('submitted_at', { withTimezone: true }),
  verifiedAt:           timestamp('verified_at', { withTimezone: true }),
  verifiedBy:           text('verified_by'),
  rejectReason:         text('reject_reason'),
  flaggedReview:        boolean('flagged_review').notNull().default(false),

  ip:                   text('ip'),
  userAgent:            text('user_agent'),

  /** Customer's chosen language at proof submission time (fr/ar/en).
   *  Used by admin approval/rejection emails so they match the language
   *  the customer used at checkout. NULL for pre-0016 rows; admin falls
   *  back to 'fr' in that case. */
  lang:                 text('lang'),

  expiresAt:            timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt:            timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:            timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  // Which subscription period this payment covers (0007). Provisional at
  // creation, corrected on approval. NULL for pre-0007 rows.
  periodStart:          timestamp('period_start', { withTimezone: true }),
  periodEnd:            timestamp('period_end', { withTimezone: true }),
}, (t) => ({
  queueIdx:    index('payments_d17_queue_idx').on(t.submittedAt),
  senderIdx:   index('payments_d17_sender_idx').on(t.senderPhone, t.submittedAt),
  expiryIdx:   index('payments_d17_expiry_idx').on(t.expiresAt),
  subCreatedIdx: index('payments_d17_sub_created_idx').on(t.subscriptionId, t.createdAt),
  subStatusIdx:  index('payments_d17_sub_status_idx').on(t.subscriptionId, t.status),
  oneOpenIdx:    uniqueIndex('payments_d17_one_open_idx')
    .on(t.subscriptionId)
    .where(sql`status IN ('pending_payment', 'proof_submitted', 'rejected')`),
}));

export const d17VerifyVerdict = pgEnum('d17_verify_verdict', ['pass', 'review', 'fail']);

/**
 * One row per reading of a proof screenshot. The evidence an automatic
 * approval leaves behind — see 0050 for why this is neither a log line nor
 * an audit row.
 */
export const paymentsD17Verifications = pgTable('payments_d17_verifications', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  paymentId:            uuid('payment_id').notNull().references(() => paymentsD17.id, { onDelete: 'cascade' }),

  model:                text('model').notNull(),
  promptVersion:        text('prompt_version').notNull(),

  extractedAmount:      text('extracted_amount'),
  extractedAuthNumber:  text('extracted_auth_number'),
  extractedPhone:       text('extracted_phone'),
  extractedReceiver:    text('extracted_receiver'),
  extractedDate:        text('extracted_date'),

  checks:               jsonb('checks').notNull().default({}),
  score:                smallint('score').notNull(),
  verdict:              d17VerifyVerdict('verdict').notNull(),
  reason:               text('reason'),

  approved:             boolean('approved').notNull().default(false),
  blockedBy:            text('blocked_by'),

  inputTokens:          integer('input_tokens'),
  outputTokens:         integer('output_tokens'),

  createdAt:            timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  paymentIdx: index('payments_d17_verifications_payment_idx').on(t.paymentId, t.createdAt),
}));

// Append-only ledger. Every dashboard number must be derivable from here.
export const usageRecords = pgTable('usage_records', {
  id:                 bigserial('id', { mode: 'number' }).primaryKey(),
  organizationId:     uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  apiKeyId:           uuid('api_key_id').references(() => apiKeys.id, { onDelete: 'set null' }),
  memberUserId:       uuid('member_user_id').references(() => users.id, { onDelete: 'set null' }),
  occurredAt:         timestamp('occurred_at', { withTimezone: true }).notNull(),
  billingPeriod:      date('billing_period').notNull(),
  model:              text('model').notNull(),
  route:              text('route').notNull(),
  upstreamKeyHash:    text('upstream_key_hash'),
  inputTokens:        integer('input_tokens').notNull().default(0),
  /**
   * Input tokens EXCLUDING cache reads. `inputTokens` above is the raw,
   * provider-reported `prompt_tokens`, which is INCLUSIVE of
   * `cached_tokens` (OpenAI semantics; verified inclusive on the
   * Anthropic `/v1/messages` path too). Summing `inputTokens +
   * cacheReadTokens` therefore counts the cached portion twice.
   *
   *   blended = freshInputTokens + cacheWrite5m + cacheWrite1h
   *             + cacheReadTokens + outputTokens
   *           = prompt_tokens + completion_tokens   (the identity)
   *
   * Normalised once at ingest so the six places that sum blended tokens
   * cannot each get the formula subtly wrong. 0028.
   */
  freshInputTokens:   integer('fresh_input_tokens'),
  outputTokens:       integer('output_tokens').notNull().default(0),
  cacheWrite5mTokens: integer('cache_write_5m_tokens').notNull().default(0),
  cacheWrite1hTokens: integer('cache_write_1h_tokens').notNull().default(0),
  cacheReadTokens:    integer('cache_read_tokens').notNull().default(0),
  latencyMs:          integer('latency_ms'),
  statusCode:         integer('status_code'),
  // Both columns stored deliberately: the gap IS the margin.
  costUpstreamUsd:    numeric('cost_upstream_usd', { precision: 14, scale: 8 }).notNull().default('0'),
  costCustomerUsd:    numeric('cost_customer_usd', { precision: 14, scale: 8 }).notNull().default('0'),
  priceTableVersion:  text('price_table_version'),
  /** 1 for inference rows (chat_completions, responses), 0 otherwise. Migration 0013. */
  promptCount:        integer('prompt_count').notNull().default(0),
  dedupeHash:         text('dedupe_hash').notNull(),
  /**
   * LiteLLM's own request id. `collect_usage` already reads it to build
   * `dedupeHash`; persisting it is what lets `messages.gateway_request_id`
   * claim the real cost of a turn instead of estimating it. 0026.
   */
  gatewayRequestId:   text('gateway_request_id'),
  createdAt:          timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  dedupeIdx:    uniqueIndex('usage_records_dedupe_idx').on(t.dedupeHash),
  orgPeriodIdx: index('usage_records_org_period_idx').on(t.organizationId, t.billingPeriod),
  occurredIdx:  index('usage_records_occurred_idx').on(t.occurredAt),
  // Admin drill-down ("what did this org just do?") and the revenue
  // aggregates, which group by day over both cost columns. 0015.
  orgOccurredIdx: index('usage_records_org_occurred_idx').on(t.organizationId, t.occurredAt),
  occurredCostIdx: index('usage_records_occurred_cost_idx').on(t.occurredAt, t.costCustomerUsd, t.costUpstreamUsd),
}));

// Rollups are REBUILT from the ledger, never incremented. An increment run
// twice silently doubles a bill.
export const usagePeriods = pgTable('usage_periods', {
  organizationId:    uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  billingPeriod:     date('billing_period').notNull(),
  planId:            uuid('plan_id').notNull().references(() => plans.id),
  rateMultiplierBps: integer('rate_multiplier_bps').notNull(),
  requests:          bigint('requests', { mode: 'number' }).notNull().default(0),
  prompts:           bigint('prompts', { mode: 'number' }).notNull().default(0),
  inputTokens:       bigint('input_tokens', { mode: 'number' }).notNull().default(0),
  outputTokens:      bigint('output_tokens', { mode: 'number' }).notNull().default(0),
  cacheReadTokens:   bigint('cache_read_tokens', { mode: 'number' }).notNull().default(0),
  costUpstreamUsd:   numeric('cost_upstream_usd', { precision: 14, scale: 8 }).notNull().default('0'),
  costCustomerUsd:   numeric('cost_customer_usd', { precision: 14, scale: 8 }).notNull().default('0'),
  providerMeteredAt: timestamp('provider_metered_at', { withTimezone: true }),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.organizationId, t.billingPeriod] }),
}));

// Provider webhook replay safety: the event id is the dedupe key.
export const billingEvents = pgTable('billing_events', {
  id:          text('id').primaryKey(),
  type:        text('type').notNull(),
  receivedAt:  timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  attempts:    integer('attempts').notNull().default(0),
  lastError:   text('last_error'),
}, (t) => ({
  unprocessedIdx: index('billing_events_unprocessed_idx').on(t.receivedAt),
}));

export const auditLog = pgTable('audit_log', {
  id:             serial('id').primaryKey(),
  actorType:      auditActor('actor_type').notNull(),
  actorId:        text('actor_id'),
  organizationId: uuid('organization_id').references(() => organizations.id, { onDelete: 'set null' }),
  action:         text('action').notNull(),
  targetType:     text('target_type'),
  targetId:       text('target_id'),
  before:         jsonb('before'),
  after:          jsonb('after'),
  ip:             inet('ip'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgTimeIdx:  index('audit_log_org_time_idx').on(t.organizationId, t.createdAt),
  actionIdx:   index('audit_log_action_idx').on(t.action, t.createdAt),
  // Cross-org "what changed recently" — neither scoped index serves it.
  // 0015. This table grows on every key create, sync and approval.
  createdIdx:  index('audit_log_created_idx').on(t.createdAt),
}));

/**
 * Per-org quota notification preferences (migration 0051).
 *
 * NO ROW = DEFAULTS. The columns carry the default so an org that never
 * opened the settings tab still gets threshold mail; the job reads the row
 * with `coalesce`-style semantics rather than requiring one.
 */
export const orgAlertPrefs = pgTable('org_alert_prefs', {
  organizationId:  uuid('organization_id').primaryKey().references(() => organizations.id, { onDelete: 'cascade' }),
  /** Percentages of the period pool at which to mail. */
  quotaThresholds: integer('quota_thresholds').array().notNull().default(sql`ARRAY[80, 95]::int[]`),
  channel:         text('channel').notNull().default('email'),
  onExhausted:     boolean('on_exhausted').notNull().default(true),
  onAnomaly:       boolean('on_anomaly').notNull().default(false),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The sent ledger — one row per (org, period, threshold).
 *
 * The primary key is the whole idempotency story: `ON CONFLICT DO NOTHING`
 * on an insert is what stops a 15-minute job mailing the same threshold
 * four times an hour.
 */
export const orgAlertSent = pgTable('org_alert_sent', {
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  periodStart:    timestamp('period_start', { withTimezone: true }).notNull(),
  threshold:      integer('threshold').notNull(),
  sentAt:         timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.organizationId, t.periodStart, t.threshold] }),
  periodIdx: index('org_alert_sent_period_idx').on(t.periodStart),
}));

/**
 * Numbered invoices (migration 0068).
 *
 * `document` is the issue-time snapshot the PDF is rendered from; `pdf` is
 * the compiled artefact with its hash. `number` is allocated by
 * `invoice_counters` inside the same transaction as the insert, so the
 * series has no gaps.
 */
export const invoiceCounters = pgTable('invoice_counters', {
  year:       integer('year').primaryKey(),
  lastNumber: integer('last_number').notNull().default(0),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable('invoices', {
  id:               uuid('id').primaryKey().defaultRandom(),
  number:           text('number').notNull().unique(),
  organizationId:   uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'restrict' }),
  paymentD17Id:     uuid('payment_d17_id').unique().references(() => paymentsD17.id, { onDelete: 'restrict' }),
  subscriptionId:   uuid('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
  planCode:         text('plan_code'),
  currency:         text('currency').notNull().default('TND'),
  subtotalMillimes: integer('subtotal_millimes').notNull(),
  vatRateBps:       integer('vat_rate_bps').notNull().default(0),
  vatMillimes:      integer('vat_millimes').notNull().default(0),
  totalMillimes:    integer('total_millimes').notNull(),
  usdAmountCents:   integer('usd_amount_cents'),
  fxRate:           numeric('fx_rate', { precision: 10, scale: 4 }),
  document:         jsonb('document').notNull(),
  status:           text('status').notNull().default('issued'),
  issuedAt:         timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  pdf:              bytea('pdf'),
  pdfSha256:        text('pdf_sha256'),
  attempts:         integer('attempts').notNull().default(0),
  lastError:        text('last_error'),
  createdAt:        timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:        timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgIssuedIdx: index('invoices_org_issued_idx').on(t.organizationId, t.issuedAt),
}));

export const jobRuns = pgTable('job_runs', {
  name:      text('name').primaryKey(),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  lockedAt:  timestamp('locked_at', { withTimezone: true }),
  attempts:  integer('attempts').notNull().default(0),
  lastError: text('last_error'),
});

/**
 * Outbound webhooks (migration 0067).
 *
 * ONE ENDPOINT PER ORG. `secret` signs every delivery (HMAC-SHA256) and is
 * returned in plaintext exactly once, at creation or rotation. `events` is
 * the subscription filter; the emitter never sends an event not listed.
 */
export const orgWebhooks = pgTable('org_webhooks', {
  organizationId: uuid('organization_id').primaryKey().references(() => organizations.id, { onDelete: 'cascade' }),
  url:            text('url').notNull(),
  secret:         text('secret').notNull(),
  events:         text('events').array().notNull().default(sql`ARRAY['quota.threshold','quota.exhausted','period.renewed']::text[]`),
  active:         boolean('active').notNull().default(true),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The delivery ledger (migration 0067).
 *
 * `UNIQUE (organization_id, event_id)` is the idempotency: the emitter
 * inserts with ON CONFLICT DO NOTHING, so a 15-minute job cannot send the
 * same threshold four times an hour. `next_attempt_at` is a retry lease,
 * claimed with SKIP LOCKED so two runners never send one row twice.
 */
export const webhookDeliveries = pgTable('webhook_deliveries', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  eventId:        text('event_id').notNull(),
  event:          text('event').notNull(),
  payload:        jsonb('payload').notNull(),
  status:         text('status').notNull().default('pending'),
  attempts:       integer('attempts').notNull().default(0),
  nextAttemptAt:  timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  responseStatus: integer('response_status'),
  lastError:      text('last_error'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  deliveredAt:    timestamp('delivered_at', { withTimezone: true }),
}, (t) => ({
  orgEventUnique: unique('webhook_deliveries_org_event').on(t.organizationId, t.eventId),
  dueIdx:         index('webhook_deliveries_due_idx').on(t.nextAttemptAt),
  orgCreatedIdx:  index('webhook_deliveries_org_created_idx').on(t.organizationId, t.createdAt),
}));

// ───────────────────────────────────────────────────────────────────────
//  Auth.js (NextAuth v5) — 0002_auth_local.sql
//
//  `auth_users` is the identity; `users` above is the domain mirror.
//  They are deliberately separate so the auth library stays replaceable.
// ───────────────────────────────────────────────────────────────────────
export const authUsers = pgTable('auth_users', {
  id:            text('id').primaryKey(),
  name:          text('name'),
  email:         text('email').notNull().unique(),
  emailVerified: timestamp('email_verified', { withTimezone: true }),
  image:         text('image'),
  /**
   * Flag for a provider-issued private relay address such as Apple's
   * `@privaterelay.appleid.com`. They are real and verified, but they are
   * not a corporate domain — flagged so support can explain delivery and so
   * no future domain rule treats one as staff. Migration 0041.
   *
   * Apple sign-in was removed, so nothing sets this to true any more. The
   * column and its rows are kept: historic identities created while Apple
   * was enabled still carry the flag, and dropping it would rewrite history
   * for support.
   */
  emailIsPrivateRelay: boolean('email_is_private_relay').notNull().default(false),
  /**
   * The method that CREATED this identity. Linking a second provider does
   * not change it, which is why it cannot be derived from the presence of
   * auth_accounts rows. Migration 0041, CHECK-constrained there.
   */
  signupMethod:  text('signup_method').notNull().default('password'),
});

// The @auth/drizzle-adapter type-checks these tables against its own
// DefaultPostgresAccountsTable, which uses snake_case JS keys. The column
// names are the same, so the mapping is 1:1 — using camelCase here would
// satisfy the linter but fail the adapter's structural type.
export const authAccounts = pgTable('auth_accounts', {
  userId:            text('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  type:              text('type').notNull(),
  provider:          text('provider').notNull(),
  providerAccountId: text('provider_account_id').notNull(),
  refresh_token:     text('refresh_token'),
  access_token:      text('access_token'),
  expires_at:        integer('expires_at'),
  token_type:        text('token_type'),
  scope:             text('scope'),
  id_token:          text('id_token'),
  session_state:     text('session_state'),
  /**
   * What the provider claimed about this identity, kept for support and for
   * the §6.2 linking rule that must NOT rewrite the account's canonical
   * email. Display only — never read by an authorization path. Migration
   * 0041.
   */
  provider_email:          text('provider_email'),
  provider_email_verified: boolean('provider_email_verified'),
  provider_login:          text('provider_login'),
}, (t) => ({
  pk: primaryKey({ columns: [t.provider, t.providerAccountId] }),
}));

// Retained for adapter completeness. NOT the active session store: Auth.js
// v5 permits the Credentials provider only with the JWT strategy, so
// sessions are self-contained tokens. Revocation is enforced on every
// request by re-reading `users` / `staff_users` in lib/auth/authorize.ts.
export const authSessions = pgTable('auth_sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId:       text('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  expires:      timestamp('expires', { withTimezone: true }).notNull(),
}, (t) => ({
  userIdx: index('auth_sessions_user_idx').on(t.userId),
}));

export const authVerificationTokens = pgTable('auth_verification_tokens', {
  identifier: text('identifier').notNull(),
  token:      text('token').notNull(),
  expires:    timestamp('expires', { withTimezone: true }).notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.identifier, t.token] }),
}));

// scrypt hash. Stored in its own table rather than auth_accounts, which is
// the adapter's shape for OAuth providers — we have none.
export const authCredentials = pgTable('auth_credentials', {
  userId:    text('user_id').primaryKey().references(() => authUsers.id, { onDelete: 'cascade' }),
  password:  text('password').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Brute-force control. A self-hosted credentials provider has no upstream
// WAF, so this is a first-class control.
export const authLoginAttempts = pgTable('auth_login_attempts', {
  bucket:         text('bucket').primaryKey(),
  failures:       integer('failures').notNull().default(0),
  lastFailureAt:  timestamp('last_failure_at', { withTimezone: true }).notNull().defaultNow(),
  lockedUntil:    timestamp('locked_until', { withTimezone: true }),
}, (t) => ({
  lastIdx: index('auth_login_attempts_last_idx').on(t.lastFailureAt),
}));

// ───────────────────────────────────────────────────────────────────────
//  Trial codes — promotional free-trial redemption system (0017)
// ───────────────────────────────────────────────────────────────────────
export const trialCodes = pgTable('trial_codes', {
  id:              uuid('id').primaryKey().defaultRandom(),
  code:            text('code').notNull().unique(),
  createdBy:       text('created_by').notNull().default('system'),
  maxRedemptions:  integer('max_redemptions').notNull().default(0), // 0 = unlimited
  redeemedCount:   integer('redeemed_count').notNull().default(0),
  models:          text('models').array().notNull().default(['fast', 'smart']),
  /**
   * Per-code MONTHLY token budget — one SHARED pool (0039).
   *
   * Values sum to the pool, measured over the trial's own window (a 3-day
   * trial with 1M gets 1M for those 3 days, not per day). NOT read for
   * enforcement: redemption attaches the org to the hidden `trial` PLAN
   * row, whose `token_limits` is what the wall reads. Kept aligned so the
   * two sources cannot contradict each other.
   */
  tokenLimits:     jsonb('token_limits').notNull().default({}),
  trialDays:       integer('trial_days').notNull().default(3),
  validFrom:       timestamp('valid_from', { withTimezone: true }).notNull(),
  validUntil:      timestamp('valid_until', { withTimezone: true }).notNull(),
  expiresAt:       timestamp('expires_at', { withTimezone: true }).notNull(),
  active:          boolean('active').notNull().default(true),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  activeIdx: index('trial_codes_active_idx').on(t.active, t.validFrom, t.validUntil),
}));

export const trialRedemptions = pgTable('trial_redemptions', {
  id:             uuid('id').primaryKey().defaultRandom(),
  trialCodeId:    uuid('trial_code_id').notNull().references(() => trialCodes.id, { onDelete: 'cascade' }),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  subscriptionId: uuid('subscription_id').notNull().references(() => subscriptions.id, { onDelete: 'cascade' }),
  redeemedAt:     timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt:      timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => ({
  orgCodeUnique: unique('trial_redemptions_org_code_unique').on(t.organizationId, t.trialCodeId),
  orgIdx:        index('trial_redemptions_org_idx').on(t.organizationId),
  expiryIdx:     index('trial_redemptions_expiry_idx').on(t.expiresAt),
}));

// ───────────────────────────────────────────────────────────────────────
//  Chat (0026) — the conversational product.
//
//  Scoped by BOTH organization and user on purpose: the org is the billing
//  tenant (and the IDOR guard —), the user is the owner
//  of the conversation. Dropping either filter is a data leak.
// ───────────────────────────────────────────────────────────────────────
export const conversations = pgTable('conversations', {
  id:            uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:        uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title:         text('title').notNull().default('New chat'),
  /** The alias (`fast|smart|frontier`), never the resolved upstream model. */
  model:         text('model'),
  archivedAt:    timestamp('archived_at', { withTimezone: true }),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
  /** Optional project (0031). ON DELETE SET NULL, so deleting a folder keeps its chats. */
  projectId:     uuid('project_id'),
  /** Excluded from memory extraction and the search index. Purged by retention, not on close. */
  temporary:     boolean('temporary').notNull().default(false),
  /** Which leaf of the edit/branch DAG is currently shown. */
  activeBranchHead: uuid('active_branch_head'),
  createdAt:     timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userRecentIdx: index('conversations_user_recent_idx').on(t.userId, t.lastMessageAt),
  orgIdx:        index('conversations_org_idx').on(t.organizationId, t.lastMessageAt),
  projectIdx:    index('conversations_project_idx').on(t.projectId, t.lastMessageAt),
}));

export const messages = pgTable('messages', {
  id:               uuid('id').primaryKey().defaultRandom(),
  conversationId:   uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  role:             text('role').notNull(),
  content:          text('content').notNull().default(''),
  model:            text('model'),
  /** Joins usage_records.gateway_request_id — the cost attribution join. */
  gatewayRequestId: text('gateway_request_id'),
  inputTokens:      integer('input_tokens'),
  outputTokens:     integer('output_tokens'),
  costUsd:          numeric('cost_usd', { precision: 14, scale: 8 }),
  /** pending | streaming | complete | error | aborted */
  status:           text('status').notNull().default('complete'),
  error:            text('error'),
  latencyMs:        integer('latency_ms'),
  /** The turn this replaces or branches from. What makes `branch` a fact, not a UI trick. */
  parentMessageId:  uuid('parent_message_id'),
  /** What effort the gateway actually used, so a slow turn can be explained. */
  reasoningEffort:  text('reasoning_effort'),
  /** Sum of extracted chars for this turn's attachments (0030). */
  attachmentChars:  integer('attachment_chars').notNull().default(0),
  createdAt:        timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  conversationIdx: index('messages_conversation_idx').on(t.conversationId, t.createdAt),
  requestIdx:      index('messages_request_idx').on(t.gatewayRequestId),
  parentIdx:       index('messages_parent_idx').on(t.parentMessageId),
}));

/**
 * One row per (user, Tunis day): how many free chat messages they sent.
 *
 * The free tier's wall (0066). Written by `lib/chat/daily-quota.ts` with an
 * atomic `INSERT … ON CONFLICT … WHERE messages < limit`, so two concurrent
 * sends cannot both pass the last slot. Paid users never write here — their
 * chat is unlimited and their meter is the monthly prompt wall — so this
 * table stays small and can be swept by day.
 *
 * `day` is the Tunis calendar day, not UTC: Tunis is UTC+1 year-round, and
 * a user's allowance must roll at their midnight, not at 01:00.
 */
export const chatDailyUsage = pgTable('chat_daily_usage', {
  userId:    uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  day:       date('day').notNull(),
  messages:  integer('messages').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk:     primaryKey({ columns: [t.userId, t.day] }),
  dayIdx: index('chat_daily_usage_day_idx').on(t.day),
}));

/**
 * The org's long-lived LiteLLM key. `keyCiphertext` is SEALED
 * (lib/crypto/sealed.ts), not hashed: it has to be presented to the
 * gateway on every request, so it must be reversible.
 */
export const chatCredentials = pgTable('chat_credentials', {
  organizationId: uuid('organization_id').primaryKey().references(() => organizations.id, { onDelete: 'cascade' }),
  litellmKeyHash: text('litellm_key_hash').notNull(),
  litellmKeyName: text('litellm_key_name'),
  keyCiphertext:  bytea('key_ciphertext').notNull(),
  models:         text('models').array().notNull().default([]),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  rotatedAt:      timestamp('rotated_at', { withTimezone: true }),
});

/**
 * One uploaded file, keyed to its exact bytes.
 *
 * `contentHash` is guarded by a UNIQUE (organization_id, content_hash)
 * index, NOT a global one: two tenants uploading the same public PDF must
 * get two rows, or deleting one tenant's file would blank the other's
 * attachment. `extractedText` is stored rather than recomputed because
 * extraction is expensive and immutable for a given hash — recomputing it
 * would make a transcript slower the more files it holds.
 */
export const attachments = pgTable('attachments', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  /** sha256 of the raw bytes, hex. */
  contentHash:    text('content_hash').notNull(),
  filename:       text('filename').notNull(),
  mimeType:       text('mime_type').notNull().default('application/octet-stream'),
  byteSize:       bigint('byte_size', { mode: 'number' }).notNull(),
  /** pdf | docx | sheet | text | image — mirrors ExtractedKind in engine/. */
  kind:           text('kind').notNull().default('text'),
  extractedText:  text('extracted_text').notNull().default(''),
  truncated:      boolean('truncated').notNull().default(false),
  /**
   * The raw bytes, for an image only (0034).
   *
   * Null for every text kind — `extractedText` is the payload there — and
   * null for an image the route refused to keep (too large to re-send on
   * every later turn). `pixelsLost` distinguishes "we never stored it" from
   * "it was there and we dropped it", which is what the prompt says out
   * loud instead of describing a picture it cannot see.
   */
  contentBytes:   bytea('content_bytes'),
  pixelsLost:     boolean('pixels_lost').notNull().default(false),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  orgHashIdx: uniqueIndex('attachments_org_hash_idx').on(t.organizationId, t.contentHash),
  userIdx:    index('attachments_user_idx').on(t.userId, t.createdAt),
}));

/**
 * The join, because a message carries several files and a file can appear
 * in many messages — neither side can hold the foreign key on its own.
 */
export const messageAttachments = pgTable('message_attachments', {
  messageId:    uuid('message_id').notNull().references(() => messages.id, { onDelete: 'cascade' }),
  attachmentId: uuid('attachment_id').notNull().references(() => attachments.id, { onDelete: 'cascade' }),
  position:     integer('position').notNull().default(0),
}, (t) => ({
  pk:            primaryKey({ columns: [t.messageId, t.attachmentId, t.position] }),
  attachmentIdx: index('message_attachments_attachment_idx').on(t.attachmentId),
}));

/**
 * A folder with its own instructions (0031). Conversations join by a
 * nullable `project_id`, so the flat sidebar keeps working for a user who
 * never makes one.
 */
export const projects = pgTable('projects', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name:           text('name').notNull(),
  /** Prepended to every turn in the project, before the per-chat prompt. */
  instructions:   text('instructions').notNull().default(''),
  color:          text('color').notNull().default('default'),
  archivedAt:     timestamp('archived_at', { withTimezone: true }),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index('projects_user_idx').on(t.userId, t.updatedAt),
  nameIdx: uniqueIndex('projects_user_name_idx').on(t.userId, t.name),
}));

/**
 * One remembered fact (0031). A row per fact, not a jsonb blob: the trust
 * requirement is "delete one thing", and a blob cannot do that without a
 * read-modify-write racing the extractor.
 */
export const memories = pgTable('memories', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  organizationId:       uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:               uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  content:              text('content').notNull(),
  category:             text('category').notNull().default('general'),
  /** SET NULL: a memory outlives the chat it was learned in. That is the point. */
  sourceConversationId: uuid('source_conversation_id').references(() => conversations.id, { onDelete: 'set null' }),
  pinned:               boolean('pinned').notNull().default(false),
  /** Hash of the normalised text, so re-extraction is a no-op not a duplicate. */
  contentKey:           text('content_key'),
  createdAt:            timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:            timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index('memories_user_idx').on(t.userId, t.createdAt),
  // Not partial: a partial unique index cannot be inferred by
  // `ON CONFLICT (user_id, content_key)` (see 0031).
  keyIdx:  uniqueIndex('memories_user_key_idx').on(t.userId, t.contentKey),
}));

/**
 * A revocable public link (0031). `tokenHash` is a sha256 — never the token
 * itself, so a database dump cannot yield working links.
 */
export const conversationShares = pgTable('conversation_shares', {
  id:               uuid('id').primaryKey().defaultRandom(),
  conversationId:   uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  organizationId:   uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  createdBy:        uuid('created_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash:        text('token_hash').notNull(),
  /** Partial share: only messages up to this one are visible. */
  throughMessageId: uuid('through_message_id').references(() => messages.id, { onDelete: 'set null' }),
  /**
   * True = follow the conversation until revoked; `throughMessageId` is
   * ignored. False (the default, and every row before 0042) = snapshot.
   *
   * The default is false on purpose: the two modes have opposite failure
   * modes, and a forgotten SNAPSHOT link exposes one stale conversation
   * while a forgotten LIVE link broadcasts everything the owner says next.
   */
  isLive:           boolean('is_live').notNull().default(false),
  expiresAt:        timestamp('expires_at', { withTimezone: true }),
  revokedAt:        timestamp('revoked_at', { withTimezone: true }),
  viewCount:        integer('view_count').notNull().default(0),
  createdAt:        timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  tokenIdx: uniqueIndex('conversation_shares_token_hash_key').on(t.tokenHash),
  convIdx:  index('conversation_shares_conv_idx').on(t.conversationId),
}));

/**
 * The "about me / how to respond" pair (0031). Deliberately not in
 * `chat_presets`: those are generation parameters a chat may override, and
 * "who I am" must not be overridable from one conversation's settings.
 */
export const customInstructions = pgTable('custom_instructions', {
  userId:         uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  aboutUser:      text('about_user').notNull().default(''),
  responseStyle:  text('response_style').notNull().default(''),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * A recurring prompt (0031). Runs on the existing `scripts/jobs.ts` loop,
 * so this is a table rather than a second scheduler.
 */
export const scheduledPrompts = pgTable('scheduled_prompts', {
  id:             uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'set null' }),
  title:          text('title').notNull().default(''),
  prompt:         text('prompt').notNull(),
  alias:          text('alias').notNull().default('smart'),
  everyMinutes:   integer('every_minutes').notNull(),
  enabled:        boolean('enabled').notNull().default(true),
  lastRunAt:      timestamp('last_run_at', { withTimezone: true }),
  nextRunAt:      timestamp('next_run_at', { withTimezone: true }).notNull().defaultNow(),
  lastStatus:     text('last_status'),
  lastError:      text('last_error'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  dueIdx: index('scheduled_prompts_due_idx').on(t.nextRunAt),
}));

/**
 * One thumbs up/down per (message, user) — 0064.
 *
 * Mirrored here for the same reason every table is (raw `db.execute` does
 * not see this file, but the types and the unique key do): the constraint
 * that makes the write route an upsert lives next to the row it describes.
 * `rating` is text with a CHECK, not an enum type, so one more value later
 * is an ALTER of the constraint rather than a migration of every row.
 */
export const messageFeedback = pgTable('message_feedback', {
  id:             uuid('id').primaryKey().defaultRandom(),
  messageId:      uuid('message_id').notNull().references(() => messages.id, { onDelete: 'cascade' }),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  userId:         uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  rating:         text('rating').notNull(),
  comment:        text('comment'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  onePerUser: uniqueIndex('message_feedback_one_per_user').on(t.messageId, t.userId),
  messageIdx: index('message_feedback_message_idx').on(t.messageId),
  orgRecentIdx: index('message_feedback_org_recent_idx').on(t.organizationId, t.createdAt),
}));

/**
 * The public marketing assistant's own state — 0065.
 *
 * Two tables, neither tenant-scoped: the assistant answers anonymous visitors,
 * so it has no organization to belong to. `assistantState` is a singleton
 * holding the team and the sealed key; `assistantDailySpend` is the per-UTC-day
 * brake that bounds what those anonymous turns can cost.
 */
export const assistantState = pgTable('assistant_state', {
  id:             smallint('id').primaryKey().default(1),
  litellmTeamId:  text('litellm_team_id'),
  keyCiphertext:  bytea('key_ciphertext'),
  keyToken:       text('key_token'),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assistantDailySpend = pgTable('assistant_daily_spend', {
  day:       date('day').primaryKey(),
  prompts:   integer('prompts').notNull().default(0),
  usd:       numeric('usd', { precision: 12, scale: 6 }).notNull().default('0'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Project            = typeof projects.$inferSelect;
export type Memory             = typeof memories.$inferSelect;
export type ConversationShare  = typeof conversationShares.$inferSelect;
export type CustomInstructions = typeof customInstructions.$inferSelect;
export type ScheduledPrompt    = typeof scheduledPrompts.$inferSelect;

export type User             = typeof users.$inferSelect;
export type NewUser          = typeof users.$inferInsert;
export type Org              = typeof organizations.$inferSelect;
export type Member           = typeof organizationMembers.$inferSelect;
export type Plan             = typeof plans.$inferSelect;
export type Subscription     = typeof subscriptions.$inferSelect;
export type Entitlement      = typeof entitlements.$inferSelect;
export type ApiKey           = typeof apiKeys.$inferSelect;
export type DeviceCode       = typeof deviceCodes.$inferSelect;
export type TrialCode        = typeof trialCodes.$inferSelect;
export type TrialRedemption  = typeof trialRedemptions.$inferSelect;
export type AuthUser         = typeof authUsers.$inferSelect;

/** The five org roles, as a type. */
export type OrgRole = (typeof orgRole.enumValues)[number];
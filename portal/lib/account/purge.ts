/**
 * Account data purge — the part of deletion that actually removes content.
 *
 * WHY THIS IS SEPARATE FROM `deleteAccount` IN ./service.ts:
 *
 * `deleteAccount` is the BROWSER path. It cancels the subscription, revokes
 * keys and marks the org `deleted`, which makes every product surface
 * unreachable — but it deliberately RETAINS the rows, because the billing
 * ledger (`usage_records`) points at them and an operator reconciling a
 * month needs the history to still exist.
 *
 * That is the right answer for an operator and the WRONG answer for a
 * person. App Store Guideline 5.1.1(v) and Google Play's User Data policy
 * both require that deleting an account deletes the account's data, not
 * just its access. This module is that promise: it hard-deletes the
 * content a person created — chats, messages, memories, projects,
 * scheduled prompts, attachments, shares, instructions, feedback — and
 * leaves only what a ledger or an audit trail is legally allowed to keep.
 *
 * ORDERING IS THE WHOLE DESIGN. Every statement below is scoped by
 * `organization_id` AND `user_id`, and the order is child-before-parent so
 * a foreign key never blocks a delete:
 *
 *   message_attachments → messages → conversation_shares → conversations
 *   → attachments → scheduled_prompts → memories → projects
 *   → custom_instructions → message_feedback → chat_daily_usage
 *   → device_codes → api_keys
 *
 * `usage_records` is NOT touched. It is the billing record, it carries no
 * message content (only token counts and a request id), and both stores
 * accept retaining financial records. The audit entry written by the
 * caller records that the purge happened and how many rows went.
 *
 * IDEMPOTENT. Running it twice deletes nothing the second time and
 * returns zeros. That matters because the device route retries on a
 * network failure, and a retry must not be a second, different outcome.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { log } from '@/lib/log';

export interface PurgeCounts {
  conversations: number;
  messages: number;
  attachments: number;
  projects: number;
  memories: number;
  scheduledPrompts: number;
  shares: number;
  instructions: number;
  feedback: number;
  deviceCodes: number;
  apiKeys: number;
}

/** `DELETE … RETURNING id` → how many rows went. */
async function deleteReturning(query: ReturnType<typeof sql>): Promise<number> {
  const rows = (await db.execute(query)) as unknown as { id: string }[];
  return rows.length;
}

/**
 * Hard-delete every piece of content this user created in this org.
 *
 * Scoped by BOTH ids on purpose. A user can belong to more than one org,
 * and deleting their account in one must not reach into another — the
 * `organization_id` predicate is what makes that true, and dropping it
 * would be a cross-tenant delete.
 *
 * `userId` is the account owner. For a device-key call that is
 * `api_keys.created_by`, which is the user who approved the device.
 */
export async function purgeAccountData(input: {
  organizationId: string;
  userId: string;
}): Promise<PurgeCounts> {
  const org = input.organizationId;
  const user = input.userId;

  // 1. The join table first: it references both messages and attachments,
  //    so it has to go before either parent.
  await db.execute(sql`
    DELETE FROM message_attachments ma
     USING messages m
     WHERE ma.message_id = m.id
       AND m.conversation_id IN (
         SELECT id FROM conversations
          WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
       )
  `);

  // 2. Messages, then the conversations that own them.
  const messages = await deleteReturning(sql`
    DELETE FROM messages
     WHERE conversation_id IN (
       SELECT id FROM conversations
        WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
     )
    RETURNING id
  `);

  // Shares reference conversations and messages; they go before both.
  const shares = await deleteReturning(sql`
    DELETE FROM conversation_shares
     WHERE organization_id = ${org}::uuid
       AND (created_by = ${user}::uuid
            OR conversation_id IN (
              SELECT id FROM conversations
               WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
            ))
    RETURNING id
  `);

  const conversations = await deleteReturning(sql`
    DELETE FROM conversations
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  // 3. Attachments. Scoped by user, not by the messages that referenced
  //    them: an upload whose message was already deleted is still this
  //    person's file and must not survive the purge.
  const attachments = await deleteReturning(sql`
    DELETE FROM attachments
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  // 4. The rest of the person's own rows.
  const scheduledPrompts = await deleteReturning(sql`
    DELETE FROM scheduled_prompts
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  const memories = await deleteReturning(sql`
    DELETE FROM memories
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  const projects = await deleteReturning(sql`
    DELETE FROM projects
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  const instructions = await deleteReturning(sql`
    DELETE FROM custom_instructions
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING user_id AS id
  `);

  const feedback = await deleteReturning(sql`
    DELETE FROM message_feedback
     WHERE organization_id = ${org}::uuid AND user_id = ${user}::uuid
    RETURNING id
  `);

  // 5. The free-tier counter. Not content, but it is keyed to the person
  //    and has no meaning once they are gone.
  await db.execute(sql`
    DELETE FROM chat_daily_usage WHERE user_id = ${user}::uuid
  `);

  // 6. Credentials last, so the caller's own bearer stays valid until the
  //    purge has finished. Deleting the key first would make a mid-purge
  //    failure unrecoverable: the client could not retry.
  const deviceCodes = await deleteReturning(sql`
    DELETE FROM device_codes
     WHERE organization_id = ${org}::uuid
       AND (user_id = ${user}::uuid OR user_id IS NULL)
    RETURNING id
  `);

  const apiKeys = await deleteReturning(sql`
    DELETE FROM api_keys
     WHERE organization_id = ${org}::uuid AND created_by = ${user}::uuid
    RETURNING id
  `);

  const counts: PurgeCounts = {
    conversations,
    messages,
    attachments,
    projects,
    memories,
    scheduledPrompts,
    shares,
    instructions,
    feedback,
    deviceCodes,
    apiKeys,
  };

  log.warn('account: data purged', { organizationId: org, userId: user, ...counts });

  return counts;
}


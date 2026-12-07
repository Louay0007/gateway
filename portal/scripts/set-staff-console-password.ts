/**
 * Set or reset ONE staff console password, without touching any customer
 * account. Reads STAFF_EMAIL, STAFF_PASSWORD (and optional STAFF_USERNAME,
 * STAFF_ROLE) from the environment.
 *
 *   docker compose run --rm --no-deps -e STAFF_EMAIL -e STAFF_PASSWORD \
 *     -e STAFF_USERNAME -e STAFF_ROLE jobs \
 *     node --experimental-transform-types \
 *       --import ./scripts/register-ts-resolve.mjs \
 *       scripts/set-staff-console-password.ts
 *
 * WHY THIS EXISTS. `make staff-username` (create-accounts.ts) is the
 * supported path, but it insists on a customer email and password and
 * resets that customer's login in the same run. For an operator who only
 * wants to restore their own console access that is a side effect with no
 * upside. This script converges the STAFF half alone, using the same
 * setStaffPassword() the console itself trusts, so the KDF parameters are
 * correct by construction.
 *
 * IDEMPOTENT. Re-running resets the password again and re-asserts role /
 * username / revocation state.
 */

import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { staffUsers } from '@/db/schema';
import { setStaffPassword } from '@/lib/auth/staff-credentials';
import { validatePassword } from '@/lib/auth/password';
import type { StaffRole } from '@/lib/auth/authorize';

const ROLES: StaffRole[] = ['read_only', 'support', 'admin', 'owner'];

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`FATAL: ${name} is not set.`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const email = need('STAFF_EMAIL').trim().toLowerCase();
  const password = need('STAFF_PASSWORD');
  const role = (process.env.STAFF_ROLE ?? 'admin') as StaffRole;
  const username = (process.env.STAFF_USERNAME ?? '').trim().toLowerCase() || null;

  if (username !== null && !/^\S{1,64}$/.test(username)) {
    console.error('FATAL: STAFF_USERNAME must be 1–64 characters with no spaces.');
    process.exit(1);
  }
  if (!ROLES.includes(role)) {
    console.error(`FATAL: STAFF_ROLE must be one of ${ROLES.join(', ')}.`);
    process.exit(1);
  }
  const verdict = validatePassword(password);
  if (!verdict.ok) {
    console.error(`FATAL: STAFF_PASSWORD rejected by policy — ${verdict.error}`);
    process.exit(1);
  }

  const row = await db.query.staffUsers.findFirst({ where: eq(staffUsers.email, email) });
  if (!row) {
    console.error(`FATAL: no staff_users row for ${email}. Create it first with: make staff-username EMAIL=${email} USERNAME=... PASSWORD=...`);
    process.exit(1);
  }

  await db
    .update(staffUsers)
    .set({
      role,
      ...(username ? { username } : {}),
      revokedAt: null,
    })
    .where(eq(staffUsers.id, row.id));

  await setStaffPassword(row.id, password);

  console.log(`  console login set for ${email} (role ${role}${username ? `, username ${username}` : ''})`);
  console.log('  existing console sessions for this account are now invalid');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

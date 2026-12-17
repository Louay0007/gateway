import '../env.mjs';
import { createLocalUser } from '../../lib/auth/create-user.ts';
import { ensurePersonalOrg } from '../../lib/auth/provision.ts';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import { eq } from 'drizzle-orm';

const email = 'customer@example.test';
const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
let domainUserId: string;
if (existing) {
  domainUserId = existing.id;
  console.log('exists', domainUserId);
} else {
  const created = await createLocalUser({ email, name: 'Salma Ben Amor', password: 'local-dev-password-1', emailVerified: true });
  domainUserId = created.domainUserId;
  console.log('created', domainUserId);
}
const org = await ensurePersonalOrg(domainUserId);
console.log('org', org.organizationId, org.liteLLMTeamError ?? 'ok');
process.exit(0);

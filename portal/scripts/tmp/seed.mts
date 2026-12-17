import { createLocalUser } from '/Users/user/Workspace/gateway/portal/lib/auth/create-user.ts';
import { ensurePersonalOrg } from '/Users/user/Workspace/gateway/portal/lib/auth/provision.ts';
import { db } from '/Users/user/Workspace/gateway/portal/db/index.ts';
import { users, organizationMembers, organizations } from '/Users/user/Workspace/gateway/portal/db/schema.ts';
import { eq } from 'drizzle-orm';

const email = 'customer@example.test';
const password = 'local-dev-password-1';

let domainUserId: string | null = null;
await db.transaction(async () => {});
const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
if (existing) {
  domainUserId = existing.id;
  console.log('exists', domainUserId);
} else {
  const created = await createLocalUser({ email, name: 'Salma Ben Amor', password, emailVerified: true });
  domainUserId = created.domainUserId;
  console.log('created', domainUserId, created.userId);
}
const org = await ensurePersonalOrg(domainUserId!);
console.log('org', org.organizationId, org.created, org.liteLLMTeamError ?? '');
const rows = await db.query.organizations.findMany();
console.log(rows.map(r => `${r.name} / ${r.slug} / ${r.status}`).join('\n'));
process.exit(0);

import { redirect } from 'next/navigation';

import { requireActiveOrg } from '@/lib/auth/authorize';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';

/** Send a free account to Billing instead of a page it has nothing to do on. */
export async function requirePlan(): Promise<void> {
  const { orgId } = await requireActiveOrg();
  const { kind } = await getAllowedModels(orgId);
  if (kind === 'free') redirect('/dashboard/billing');
}

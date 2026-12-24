import type { Metadata } from "next";

import { UsageView } from "@/components/dashboard/usage-view";
import { requirePlan } from "@/lib/dashboard/require-plan";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.usage") };
}

/**
 * /dashboard/usage — the ledger.
 *
 * No heading here: the sticky shell header already renders the page title
 * (`titleForPath`), and `UsageView` opens with its own `PageHeader` carrying
 * the lede and the filter actions. A third title would be the third copy of
 * the same word on one screen.
 */
export const dynamic = "force-dynamic";

export default async function UsagePage() {
  await requirePlan();
  return <UsageView />;
}

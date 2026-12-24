import type { Metadata } from "next";

import { BillingView } from "@/components/dashboard/billing-view";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.billing") };
}

/**
 * /dashboard/billing — plan, spend and the way you pay.
 *
 * The heading lives in `BillingView`'s `PageHeader`, beside the refresh and
 * change-plan actions. The shell header already names the page.
 */
export default function BillingPage() {
  return <BillingView />;
}

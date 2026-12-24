import type { Metadata } from "next";

import { DocsContent } from "@/components/docs/docs-content";
import { requirePlan } from "@/lib/dashboard/require-plan";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.docs") };
}

/**
 * /dashboard/docs — the same integration guide, inside the product
 * shell. No local header: DocsContent already renders the hero, so a
 * second title here duplicated it. CTA points at the keys page.
 */
export const dynamic = "force-dynamic";

export default async function DashboardDocsPage() {
  await requirePlan();
  return <DocsContent dashboard />;
}

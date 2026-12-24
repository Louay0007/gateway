import type { Metadata } from "next";

import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.overview") };
}

/**
 * /dashboard — a shell. The data lives in `DashboardOverview` because it
 * is fetched client-side from `/api/subscription` and `/api/keys`, and a
 * server component cannot hand a promise to a client component.
 */
export default function DashboardPage() {
  return <DashboardOverview />;
}

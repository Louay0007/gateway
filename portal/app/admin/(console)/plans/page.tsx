import type { Metadata } from "next";

import {
  AdminHeader,
  AdminPage,
  AdminSection,
  AdminStat,
} from "@/components/admin/stat-card";
import { PlanManager } from "@/components/admin/plan-manager";
import { listPlansAdmin } from "@/lib/admin/plans";
import { staffAtLeast, type StaffRole } from "@/lib/auth/authorize";
import { currentStaffRole } from "@/lib/auth/authorize";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.plans.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/plans — the catalog editor.
 *
 * `plans` had ZERO insert/update/delete in application code before this:
 * the only writers were migration 0003 and whatever an operator typed
 * into psql. That made the three levers that define the business —
 * `price_cents`, `rate_multiplier_bps`, `hard_cap_cents` — editable only
 * by hand-editing rows against a live database.
 *
 * OWNER-GATED, not admin. `admin` can suspend an account or record a
 * refund for ONE customer. A plan edit moves money for every customer on
 * it, and changes what every future customer buys. That is one tier up,
 * deliberately.
 */
export default async function AdminPlansPage() {
  const { t } = await getT();
  const role = (await currentStaffRole()) as StaffRole;
  const plans = await listPlansAdmin();
  const canEdit = role !== null && staffAtLeast(role, "owner");

  const live = plans.filter((p) => p.public);
  const cheapest = live.length > 0 ? Math.min(...live.map((p) => p.rateMultiplierBps)) : null;
  const subscribers = plans.reduce((a, p) => a + p.subscriberCount, 0);

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.plans.title")}
        description={t("admin.plans.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label={t("admin.plans.plans")}
          value={plans.length}
          hint={t("admin.plans.published", { count: String(live.length) })}
        />
        <AdminStat
          label={t("admin.plans.lowestMultiplier")}
          value={cheapest === null ? null : `${(cheapest / 10000).toFixed(2)}×`}
          hint={
            cheapest !== null && cheapest < 12000
              ? t("admin.plans.subsidising")
              : t("admin.plans.marginSafe")
          }
          tone={cheapest !== null && cheapest < 12000 ? "warning" : "positive"}
        />
        <AdminStat
          label={t("admin.plans.subscriptions")}
          value={subscribers}
          hint={t("admin.plans.subscriptionsHint")}
        />
      </dl>

      <div className="mt-8">
        <AdminSection
          title={t("admin.plans.catalog")}
          description={t("admin.plans.catalogDescription")}
        >
          <PlanManager plans={plans} canEdit={canEdit} />
        </AdminSection>
      </div>
    </AdminPage>
  );
}
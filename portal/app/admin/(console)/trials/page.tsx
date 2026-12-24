import type { Metadata } from "next";

import { AdminHeader, AdminPage, AdminSection, AdminStat } from "@/components/admin/stat-card";
import { TrialManager } from "@/components/admin/trial-manager";
import { currentStaffRole, staffAtLeast } from "@/lib/auth/authorize";
import { listTrialCodes } from "@/lib/admin/trials";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.trials.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/trials — campaign codes and who used them.
 *
 * OWNER-GATED for writes, like the plan catalog: a code is money with no
 * customer attached, so a mistake costs revenue across everyone who redeems it.
 * Reads are open to any staff role.
 *
 * The redemption COUNT is what makes this useful — a campaign nobody redeemed
 * is a campaign to stop, and that question could not be asked before.
 */
export default async function AdminTrialsPage() {
  const { t } = await getT();
  const [codes, role] = await Promise.all([listTrialCodes(), currentStaffRole()]);
  const canManage = role !== null && staffAtLeast(role, "owner");

  const live = codes.filter((c) => c.active).length;
  const totalRedemptions = codes.reduce((a, c) => a + c.liveRedemptions, 0);

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.trials.title")}
        description={t("admin.trials.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label={t("admin.trials.codes")}
          value={codes.length}
          hint={t("admin.trials.codesHint")}
        />
        <AdminStat
          label={t("admin.trials.live")}
          value={live}
          hint={t("admin.trials.liveHint")}
        />
        <AdminStat
          label={t("admin.trials.redemptions")}
          value={totalRedemptions}
          hint={t("admin.trials.redemptionsHint")}
          tone={totalRedemptions > 0 ? "positive" : "neutral"}
        />
      </dl>

      <div className="mt-8">
        <AdminSection
          title={t("admin.trials.codesTitle")}
          description={t("admin.trials.codesDescription")}
        >
          <TrialManager
            codes={codes.map((c) => ({
              id: c.id,
              code: c.code,
              trialDays: c.trialDays,
              maxRedemptions: c.maxRedemptions,
              redeemedCount: c.redeemedCount,
              liveRedemptions: c.liveRedemptions,
              models: c.models,
              validUntil: c.validUntil,
              active: c.active,
            }))}
            canManage={canManage}
          />
        </AdminSection>
      </div>
    </AdminPage>
  );
}

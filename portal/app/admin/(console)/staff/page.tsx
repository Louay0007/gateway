import type { Metadata } from "next";

import {
  AdminHeader,
  AdminPage,
  AdminSection,
  AdminStat,
} from "@/components/admin/stat-card";
import { StaffManager } from "@/components/admin/staff-manager";
import { listStaff } from "@/lib/admin/staff";
import { STAFF_ROLE_SUMMARY, STAFF_ROLES } from "@/lib/auth/staff-roles";
import { currentStaffRole, staffAtLeast } from "@/lib/auth/authorize";
import { auth } from "@/auth";
import { db } from "@/db";
import { staffUsers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.staff.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/staff — who can reach this console.
 *
 * Until 0015 `staff_users` was written only by `scripts/create-accounts.ts`,
 * so granting an operator access meant a shell on the VPS — and so did
 * revoking it. Both now happen here.
 *
 * THE RANK TABLE IS RENDERED UNDER THE TABLE, not just used to gate
 * things. The ladder is documented where it is actually used, so an
 * operator granting `support` can read what that role does instead of
 * guessing from the word.
 */
export default async function AdminStaffPage() {
  const { t } = await getT();
  const role = await currentStaffRole();
  const canManage = role !== null && staffAtLeast(role, "owner");
  const [staff, session] = await Promise.all([listStaff(), auth()]);

  // The signed-in operator's own id, so the UI can hide the controls
  // that the server will refuse anyway. `currentStaffRole` resolves the
  // ROLE; this resolves the ID.
  const self = session?.user?.email
    ? await db.query.staffUsers.findFirst({
        where: eq(staffUsers.email, session.user.email),
        columns: { id: true },
      })
    : null;

  const active = staff.filter((s) => !s.revokedAt);
  const revoked = staff.filter((s) => s.revokedAt);
  const owners = active.filter((s) => s.role === "owner");
  const missingCredential = active.filter((s) => !s.hasCredential);

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.staff.title")}
        description={t("admin.staff.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-4">
        <AdminStat
          label={t("admin.staff.active")}
          value={active.length}
          hint={t("admin.staff.totalOnRecord", { count: String(staff.length) })}
        />
        <AdminStat
          label={t("admin.staff.owners")}
          value={owners.length}
          hint={
            owners.length <= 1
              ? t("admin.staff.onlyOneOwner")
              : t("admin.staff.canGrantRevoke")
          }
          tone={owners.length <= 1 ? "warning" : "neutral"}
        />
        <AdminStat
          label={t("admin.staff.revoked")}
          value={revoked.length}
          hint={t("admin.staff.revokedHint")}
        />
        <AdminStat
          label={t("admin.staff.cannotSignIn")}
          value={missingCredential.length}
          // 0053: this counts rows with no CONSOLE credential (a username plus
          // a staff_credentials row), not rows with no portal `users` mirror —
          // which is what it counted before the console login existed.
          hint={t("admin.staff.cannotSignInHint")}
          tone={missingCredential.length > 0 ? "warning" : "positive"}
        />
      </dl>

      <div className="mt-8">
        <AdminSection
          title={t("admin.staff.roster")}
          description={t("admin.staff.rosterDescription")}
        >
          <StaffManager
            staff={staff}
            roles={STAFF_ROLES}
            roleSummary={STAFF_ROLE_SUMMARY}
            canManage={canManage}
            selfId={self?.id ?? null}
          />
        </AdminSection>
      </div>
    </AdminPage>
  );
}
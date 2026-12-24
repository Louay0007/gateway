import type { Metadata } from "next";

import { SettingsPanel, resolveSettingsTab } from "@/components/settings/settings-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.settings") };
}
export const dynamic = "force-dynamic";

/**
 * /dashboard/settings — the settings page, in the console shell.
 *
 * The only renderer of `SettingsPanel`. `/settings` is a 301 here. It used
 * to render `SettingsForms` (profile, password, danger) and nothing else,
 * so "where do I change my password" had a page silently lacking AI and
 * notifications.
 *
 * The guard is the (app) layout's — it already redirects an anonymous
 * request to /sign-in, so repeating `currentUser()` here would be a second
 * database read per render for the same answer.
 *
 * `?tab=` works here too, so a link written for one shell keeps working in
 * the other.
 */

export default async function DashboardSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;

  // Retired tabs (`?tab=plan|usage|keys|billing`) are forwarded by
  // `redirects()` in next.config BEFORE this renders. A redirect() here
  // returns 200 with a client-side meta tag, so a curl or a crawler would
  // see the old page as alive — measured on the live box.
  const tab = resolveSettingsTab(sp.tab);

  return (
    // The console layout has no max width (Usage and Billing want every
    // pixel), but a form stretched across a wide monitor puts its label far
    // from its field. The measure belongs to the page.
    <div className="mx-auto w-full max-w-4xl py-2">
      <SettingsPanel tab={tab} />
    </div>
  );
}

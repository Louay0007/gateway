import type { Metadata } from "next";
import Link from "next/link";
import {
  ChartLineUp,
  CreditCard,
  Key,
  ShieldCheck,
} from "@phosphor-icons/react/dist/ssr";

import { SettingsPanel, resolveSettingsTab } from "@/components/settings/settings-panel";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Account Settings" };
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
const ACCOUNT_PAGES = [
  { href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard },
  { href: "/dashboard/usage", label: "Usage", icon: ChartLineUp },
  { href: "/dashboard/keys", label: "API keys", icon: Key },
  { href: "/dashboard/redeem", label: "Redeem a code", icon: ShieldCheck },
] as const;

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
    // `max-w-4xl`. The console layout deliberately has no max width — Usage
    // and Billing want every pixel — but a settings form stretched across a
    // 2560px monitor puts a 120px label 2000px from its field. The measure
    // belongs to the page, not the group.
    <div className="mx-auto grid w-full max-w-4xl gap-6">
      {/* `h2`: the shell's sticky header already owns the page's `h1`
          (site-header.tsx), so a second `h1` here would be a duplicate
          heading, not a bigger one. */}
      <PageHeader
        size="console"
        lede="Your account: who you are, how the model answers you, and the way out."
      />

      {/* Plan, usage, keys and billing each have their own page — this row is
          the signpost to them, so a customer looking for "my plan" under
          Settings does not have to guess the sidebar. */}
      <nav aria-label="Account pages" className="flex flex-wrap gap-2">
        {ACCOUNT_PAGES.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <SettingsPanel tab={tab} />
    </div>
  );
}

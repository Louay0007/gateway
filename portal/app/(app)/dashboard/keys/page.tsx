import type { Metadata } from "next";

import { KeysView } from "@/components/dashboard/keys-view";
import { requirePlan } from "@/lib/dashboard/require-plan";

export const metadata: Metadata = { title: "API Keys" };

/**
 * /dashboard/keys — the credential manager.
 *
 * The heading lives in `KeysView`'s `PageHeader`, beside the create action.
 * The shell header already names the page; a second `h2` here would repeat
 * it with no action attached to it.
 */
export const dynamic = "force-dynamic";

export default async function KeysPage() {
  await requirePlan();
  return <KeysView />;
}

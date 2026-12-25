"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * The two recoverability actions, as a client island.
 *
 * WHY A CLIENT COMPONENT FOR TWO BUTTONS. Both call a route that writes and
 * audits; both need a pending state, a toast and a `router.refresh()` so the
 * page reflects the new state without a manual reload. Inlining them as server
 * actions would mean two more `'use server'` modules for eight lines each.
 *
 * NEITHER IS A PASSWORD RESET. Unlocking clears a throttle bucket; re-sending
 * mails a confirmation link the customer still has to click. Staff cannot set a
 * customer's password — that would be impersonation by another name, which the
 * console does not do.
 */
export function CustomerRecoveryActions({
  email,
  lockedOut,
  verified,
}: {
  email: string;
  lockedOut: boolean;
  verified: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = React.useState<"unlock" | "verify" | null>(null);

  async function post(path: string, which: "unlock" | "verify") {
    setBusy(which);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string }; message?: string }
        | null;

      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.customerRecovery.actionFailed"));
        return;
      }
      toast.success(localize(data?.message) ?? t("admin.customerRecovery.done"));
      router.refresh();
    } catch {
      toast.error(t("admin.customerRecovery.networkFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={busy !== null || !lockedOut}
        onClick={() => post("/api/admin/system/unlock", "unlock")}
      >
        {busy === "unlock"
          ? t("admin.customerRecovery.unlocking")
          : lockedOut
            ? t("admin.customerRecovery.unlock")
            : t("admin.customerRecovery.notLockedOut")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={busy !== null || verified}
        onClick={() => post("/api/admin/system/resend-verification", "verify")}
      >
        {busy === "verify"
          ? t("admin.customerRecovery.sending")
          : verified
            ? t("admin.customerRecovery.alreadyVerified")
            : t("admin.customerRecovery.resendVerification")}
      </Button>
    </div>
  );
}

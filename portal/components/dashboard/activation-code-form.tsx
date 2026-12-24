"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

/**
 * ActivationCodeForm — apply a single-use code for one paid month.
 *
 * Same shape as `components/trial/redeem-form.tsx`, on purpose: the two
 * cards on /dashboard/redeem look alike and behave alike. On success the
 * response names the plan and the end date, and `router.refresh()`
 * reloads the server-rendered page so the active plan shows at once.
 */
export function ActivationCodeForm({ onActivated }: { onActivated?: () => void } = {}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;

    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/activation-codes/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });

      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            message?: string;
            syncOk?: boolean;
            error?: { code?: string; message?: string };
          }
        | null;

      if (res.ok && data?.ok) {
        setStatus("success");
        setMessage(
          `${data.message ?? "Code activated."} Your invoice is on its way to your email.` +
            (data.syncOk === false ? " Limits may take a few minutes to reach the gateway." : ""),
        );
        toast.success("Activation code applied.");
        onActivated?.();
        setTimeout(() => router.refresh(), 1200);
      } else {
        setStatus("error");
        setMessage(data?.error?.message ?? "That code could not be activated.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-2">
        <Label htmlFor="activation-code">Activation code</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="activation-code"
            type="text"
            placeholder="ZN-PRO-7K2M-9QXD"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            disabled={status === "loading" || status === "success"}
            className="min-w-0 flex-1 font-mono uppercase tracking-wider"
          />
          <Button
            type="submit"
            disabled={status === "loading" || status === "success" || !code.trim()}
          >
            {status === "loading" ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Activating…
              </>
            ) : status === "success" ? (
              "Activated"
            ) : (
              "Activate this month"
            )}
          </Button>
        </div>
      </div>

      {status === "error" && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {status === "success" && (
        <div className="flex items-start gap-2 rounded-md border border-success/30 bg-success/10 p-3 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </form>
  );
}

"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiSend } from "@/lib/api/use-api";
import { useT } from "@/lib/i18n/client";

/**
 * NewsletterForm — the footer's email capture.
 *
 * The footer used to paint an `<input>` and a "Join" button with no handler:
 * a dead form on a public site reads as an unfinished product. This posts
 * the address to `/api/newsletter`, which normalizes it, dedupes it in
 * Postgres, and answers the same for a new and an already-subscribed address.
 *
 * The field and button are the shared `Input` and `Button` primitives; only
 * the palette is scoped to the footer's `--mkt-*` tokens, because the footer
 * is pinned dark while the rest of the app may be light.
 */
export function NewsletterForm() {
  const t = useT();
  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<"idle" | "submitting" | "joined" | "error">(
    "idle",
  );
  const [message, setMessage] = React.useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;

    const value = email.trim();
    if (!value) {
      setStatus("error");
      setMessage(t("mkt.newsletter.empty"));
      return;
    }

    setStatus("submitting");
    setMessage("");

    const result = await apiSend<{ ok: true; message: string }>("/api/newsletter", {
      method: "POST",
      body: { email: value },
    });

    if ("error" in result) {
      setStatus("error");
      setMessage(localize(result.error.message));
      return;
    }

    setStatus("joined");
    setMessage(t("mkt.newsletter.success"));
    setEmail("");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 max-w-xs">
      <label htmlFor="footer-newsletter-email" className="sr-only">
        {t("mkt.newsletter.label")}
      </label>
      <div className="flex gap-2">
        <Input
          id="footer-newsletter-email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t("mkt.newsletter.placeholder")}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (status !== "submitting") {
              setStatus("idle");
              setMessage("");
            }
          }}
          aria-invalid={status === "error"}
          aria-describedby="footer-newsletter-status"
          disabled={status === "submitting"}
          className="h-9 border-mkt-line-strong bg-mkt-surface text-mkt-ink placeholder:text-mkt-faint focus-visible:border-mkt-accent focus-visible:ring-mkt-accent/40"
        />
        <Button
          type="submit"
          size="sm"
          disabled={status === "submitting"}
          className="h-9 shrink-0 bg-mkt-accent px-3 text-mkt-accent-ink hover:bg-mkt-accent/90"
        >
          {status === "submitting" ? t("mkt.newsletter.joining") : t("mkt.newsletter.join")}
        </Button>
      </div>
      <p
        id="footer-newsletter-status"
        role="status"
        aria-live="polite"
        className="mt-2 min-h-4 text-xs text-mkt-muted"
      >
        {status === "joined" || status === "error" ? message : ""}
      </p>
    </form>
  );
}

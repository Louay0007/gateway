"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { FileText, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Panel } from "@/components/dashboard/panel";
import { useApi } from "@/lib/api/use-api";
import type { InvoiceListResponse } from "@/lib/api/types";
import { formatMillimes } from "@/lib/invoices/format";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * InvoiceHistory — the customer's own numbered invoices.
 *
 * Every row is a legal document issued when a payment activated the
 * subscription, with a frozen snapshot of the plan and period. The payment
 * processor holds the money side; this is the record WE issued, so a customer asking for a
 * receipt has an answer inside the product instead of an email to support.
 *
 * A row whose PDF is not ready renders as pending, not as a dead link. The
 * PDF route answers 409 in that window on purpose, so the UI says so before
 * the click rather than after it.
 */
export function InvoiceHistory({ activations = 0 }: { activations?: number }) {
  const t = useT();
  const locale = useLocale();
  const { data, error, loading, reload } = useApi<InvoiceListResponse>("/api/invoices");
  const invoices = data?.data ?? [];

  // The invoice is issued by a job up to a minute after the code is redeemed.
  React.useEffect(() => {
    if (!activations) return;
    let polls = 0;
    const timer = setInterval(() => {
      reload();
      if (++polls >= 12) clearInterval(timer);
    }, 10_000);
    return () => clearInterval(timer);
  }, [activations, reload]);

  return (
    <Panel
      header={t("dash.invoices.title")}
      description={t("dash.invoices.description")}
      contentClassName="px-0"
    >
      {loading ? (
        <div className="grid gap-3 px-5 py-5 sm:px-6" aria-busy="true">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
          <p className="text-sm text-destructive">{localize(error.message)}</p>
          <Button size="sm" variant="outline" onClick={reload}>
            <RefreshCw />
            {t("common.retry")}
          </Button>
        </div>
      ) : invoices.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground sm:px-6">
          {t("dash.invoices.empty")}
        </p>
      ) : (
        <ul className="divide-y">
          {invoices.map((invoice) => (
            <li
              key={invoice.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6"
            >
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-mono text-sm font-medium">{invoice.number}</span>
                <span className="text-xs text-muted-foreground">
                  {t("dash.invoices.issued", {
                    date: new Date(invoice.issuedAt).toLocaleDateString(
                      locale === "fr" ? "fr-FR" : "en-US",
                      { dateStyle: "medium", timeZone: "UTC" },
                    ),
                  })}
                  {invoice.hasPdf ? null : t("dash.invoices.generating")}
                </span>
              </div>
              <span className="text-sm tabular-nums">
                {formatMillimes(invoice.totalMillimes)}
              </span>
              {invoice.hasPdf ? (
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href={`/api/invoices/${invoice.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                >
                  <FileText />
                  {t("dash.invoices.pdf")}
                </Button>
              ) : (
                <Badge variant="outline">{t("dash.invoices.pending")}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

"use client";

import { FileText, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useApi } from "@/lib/api/use-api";
import type { InvoiceListResponse } from "@/lib/api/types";
import { formatMillimes } from "@/lib/invoices/format";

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
export function InvoiceHistory() {
  const { data, error, loading, reload } = useApi<InvoiceListResponse>("/api/invoices");
  const invoices = data?.data ?? [];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4" />
              Invoices
            </CardTitle>
            <CardDescription>
              Numbered receipts for every activation on this account.
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={reload}
            aria-label="Refresh invoices"
            disabled={loading}
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {loading ? (
          <div className="grid gap-2" aria-hidden>
            <div className="h-10 rounded-lg bg-muted" />
            <div className="h-10 rounded-lg bg-muted" />
          </div>
        ) : error ? (
          <p role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        ) : invoices.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No invoices yet. Invoices are issued after a plan activation recorded by staff.
          </p>
        ) : (
          invoices.map((invoice) => (
            <div
              key={invoice.id}
              className="grid gap-1 rounded-lg border px-3 py-2"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-medium">{invoice.number}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-muted-foreground">
                    {formatMillimes(invoice.totalMillimes)}
                  </span>
                  {invoice.hasPdf ? (
                    <Badge variant="secondary">ready</Badge>
                  ) : (
                    <Badge variant="outline">pending</Badge>
                  )}
                </span>
              </div>
              <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Issued {new Date(invoice.issuedAt).toLocaleDateString("en-US", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  })}
                </span>
                {invoice.hasPdf ? (
                  <a
                    href={`/api/invoices/${invoice.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    <FileText className="size-3.5" />
                    PDF
                  </a>
                ) : (
                  <span>Generating…</span>
                )}
              </p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

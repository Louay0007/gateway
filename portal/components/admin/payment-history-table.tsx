"use client";

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { dateTime } from "@/lib/dashboard/format";
import { formatMillimes } from "@/lib/invoices/format";
import type { CardPaymentRow } from "@/lib/admin/payments";
import type { InvoiceListRow } from "@/lib/invoices/data";

/**
 * The activation list on /admin/payments.
 *
 * Deliberately amount-light: the rail stores no amount, so this table shows
 * WHICH account, WHICH plan, WHEN — and the invoice issued for that exact
 * activation, joined on `activation_event_id` rather than guessed from a
 * date. A support conversation needs "was this charged, and where is the
 * document"; the two rows now sit side by side.
 */
export function PaymentHistoryTable({
  rows,
  invoices = [],
}: {
  rows: CardPaymentRow[];
  invoices?: InvoiceListRow[];
}) {
  const invoiceFor = new Map(
    invoices
      .filter((i) => i.activationEventId)
      .map((i) => [i.activationEventId!, i] as const),
  );
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Account</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Rail</TableHead>
            <TableHead>Invoice</TableHead>
            <TableHead className="pr-4 text-right">When</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="pl-4">
                {p.organizationId ? (
                  <Link
                    href={`/admin/orgs/${p.organizationId}`}
                    className="font-medium hover:underline"
                  >
                    {p.organizationName ?? "—"}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-xs">{p.planCode ?? "no plan"}</TableCell>
              <TableCell>
                <Badge variant="outline">{p.status}</Badge>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{p.rail}</TableCell>
              <TableCell>
                {(() => {
                  const invoice = invoiceFor.get(p.id);
                  if (!invoice) {
                    return <span className="text-xs text-muted-foreground">—</span>;
                  }
                  return (
                    <span className="grid gap-0.5">
                      <Link
                        href={`/admin/orgs/${p.organizationId ?? ""}#invoices`}
                        className="font-mono text-xs hover:underline"
                      >
                        {invoice.number}
                      </Link>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatMillimes(invoice.totalMillimes)} · {invoice.hasPdf ? "ready" : "pending"}
                      </span>
                    </span>
                  );
                })()}
              </TableCell>
              <TableCell className="pr-4 text-right text-xs text-muted-foreground">
                {dateTime(p.activatedAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

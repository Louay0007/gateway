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
import type { CardPaymentRow } from "@/lib/admin/payments";

/**
 * The activation list on /admin/payments.
 *
 * Deliberately column-light: the rail stores no amount and no receipt, so
 * this table shows WHICH account, WHICH plan, and WHEN — the three facts a
 * support conversation actually needs, and the three we can prove.
 */
export function PaymentHistoryTable({ rows }: { rows: CardPaymentRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Account</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Rail</TableHead>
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

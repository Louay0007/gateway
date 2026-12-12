import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ShieldX } from "lucide-react";

import { redirect } from "next/navigation";
import { currentStaffSession } from "@/lib/auth/staff-session";

import { AdminHeader, AdminPage } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateFr, formatMillimes, tunisDateIso } from "@/lib/invoices/format";
import { invoiceForVerification } from "@/lib/invoices/data";
import { invoiceVerifySecret, parseSealParams, verifySeal } from "@/lib/invoices/verify";

export const metadata: Metadata = { title: "Invoice verification" };
export const dynamic = "force-dynamic";

/**
 * /admin/invoices/verify?v=1&n=…&t=…&d=…&s=… — what the QR on a PDF opens.
 *
 * TWO INDEPENDENT CHECKS, SHOWN SEPARATELY:
 *
 *   1. the signature: the fields were signed with our secret, so they are
 *      what we printed (a forger who edits the total breaks this);
 *   2. the database: the same number exists and carries the same total and
 *      date (a valid signature for a document we never issued fails this).
 *
 * Only both together mean "authentic". Collapsing them into one badge would
 * hide which one failed, which is exactly what an operator needs to know.
 */
export default async function VerifyInvoicePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // See the list page: the layout's redirect arrives after this page has
  // streamed. Nothing is read or rendered before the session exists.
  if (!(await currentStaffSession())) redirect("/admin/login");

  const parsed = parseSealParams(sp);
  const secret = invoiceVerifySecret();

  if (!parsed || !secret) {
    return (
      <AdminPage>
        <AdminHeader
          title="Invoice verification"
          description="Open this page by scanning the QR code on an invoice."
        />
        <div className="mt-8 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {secret
            ? "This link is incomplete or malformed. Scan the QR code on the invoice again."
            : "INVOICE_VERIFY_SECRET is not set on this deployment, so no seal can be checked."}
        </div>
      </AdminPage>
    );
  }

  const { seal, signature } = parsed;
  // Signature over the printed fields, and the stored row, in parallel.
  const [row] = await Promise.all([invoiceForVerification(seal.number)]);

  const signatureOk = verifySeal(secret, seal, signature);
  const totalOk = row !== null && row.totalMillimes === seal.totalMillimes;
  const dateOk = row !== null && tunisDateIso(row.issuedAt) === seal.issuedOn;
  const statusOk = row !== null && row.status === "issued";
  const authentic = signatureOk && totalOk && dateOk && statusOk;

  const check = (ok: boolean, label: string, detail: string) => (
    <div className="flex items-start justify-between gap-6 border-t border-border py-3 first:border-t-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      </div>
      {ok ? (
        <Badge variant="secondary">match</Badge>
      ) : (
        <Badge variant="destructive">mismatch</Badge>
      )}
    </div>
  );

  return (
    <AdminPage>
      <AdminHeader
        title="Invoice verification"
        description="A seal check against the printed fields, and against the invoice stored here."
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/admin/invoices" />}>
            All invoices
          </Button>
        }
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            {authentic ? (
              <BadgeCheck className="size-6" aria-hidden />
            ) : (
              <ShieldX className="size-6" aria-hidden />
            )}
            <div>
              <p className="text-lg font-semibold tracking-tight">
                {authentic ? "Authentic invoice" : "Not authenticated"}
              </p>
              <p className="text-sm text-muted-foreground font-mono">{seal.number}</p>
            </div>
          </div>

          <div className="mt-6">
            {check(
              signatureOk,
              "Signature",
              "The number, total and date carry a valid HMAC from this deployment.",
            )}
            {check(totalOk, "Total", `${formatMillimes(seal.totalMillimes)} printed vs ${row ? formatMillimes(row.totalMillimes) : "no row"} stored.`)}
            {check(dateOk, "Issue date", `${formatDateFr(seal.issuedOn)} printed vs ${row ? formatDateFr(row.issuedAt) : "no row"} stored.`)}
            {check(statusOk, "Status", row ? `The stored invoice is "${row.status}".` : "No invoice with this number exists.")}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Stored record
          </p>
          {row ? (
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Account</dt>
                <dd className="text-right font-medium">{row.orgName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Issued</dt>
                <dd className="text-right">{formatDateFr(row.issuedAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Total</dt>
                <dd className="text-right">{formatMillimes(row.totalMillimes)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">PDF</dt>
                <dd className="text-right">{row.hasPdf ? "ready" : "pending"}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-muted-foreground">
              No invoice with this number exists in the database.
            </p>
          )}
        </div>
      </div>
    </AdminPage>
  );
}

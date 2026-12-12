import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, ShieldX } from "lucide-react";

import { currentStaffSession } from "@/lib/auth/staff-session";
import { AdminHeader, AdminPage } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { invoiceVerifySecret, parseBarcodeToken, verifyBarcodeToken } from "@/lib/invoices/verify";
import { formatDateFr, formatMillimes, tunisDateIso } from "@/lib/invoices/format";
import { invoiceForVerification } from "@/lib/invoices/data";

export const metadata: Metadata = { title: "Invoice verification" };
export const dynamic = "force-dynamic";

/**
 * /admin/invoices/verify?code=ZA-2026-000042-<nonce>-<signature>
 * — what the barcode under an invoice carries.
 *
 * THREE INDEPENDENT CHECKS, SHOWN SEPARATELY:
 *
 *   1. nonce: the code was issued for THIS invoice. The nonce is derived
 *      from the row's uuid, so a code copied from another invoice fails;
 *   2. signature: number, total, date and nonce carry a valid HMAC from
 *      this deployment (editing any field breaks it);
 *   3. status: the stored invoice is still issued (not void).
 *
 * Only all three together mean "authentic". Collapsing them into one badge
 * would hide which one failed, which is what an operator needs to know.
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

  const raw = Array.isArray(sp.code) ? sp.code[0] : sp.code;
  const parsed = raw ? parseBarcodeToken(raw) : null;
  const secret = invoiceVerifySecret();

  if (!parsed || !secret) {
    return (
      <AdminPage>
        <AdminHeader
          title="Invoice verification"
          description="Scan the barcode under an invoice, or paste the code printed beneath it."
        />
        <VerifyForm />
        <div className="mt-6 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {secret
            ? "This code is incomplete or malformed. Scan the barcode again, or paste the full code."
            : "INVOICE_VERIFY_SECRET is not set on this deployment, so no code can be checked."}
        </div>
      </AdminPage>
    );
  }

  const row = await invoiceForVerification(parsed.number);
  const identity = row
    ? {
        id: row.id,
        number: row.number,
        totalMillimes: row.totalMillimes,
        issuedOn: tunisDateIso(row.issuedAt),
      }
    : null;
  const verdict = identity
    ? verifyBarcodeToken(secret, parsed, identity)
    : { nonceOk: false, signatureOk: false };
  const statusOk = row !== null && row.status === "issued";
  const authentic = verdict.nonceOk && verdict.signatureOk && statusOk;

  const check = (ok: boolean, label: string, detail: string) => (
    <div className="flex items-start justify-between gap-6 border-t border-border py-3 first:border-t-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      </div>
      {ok ? <Badge variant="secondary">match</Badge> : <Badge variant="destructive">mismatch</Badge>}
    </div>
  );

  return (
    <AdminPage>
      <AdminHeader
        title="Invoice verification"
        description="One code authenticates one invoice: the nonce is bound to the row, and the signature covers its number, total and date."
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/admin/invoices" />}>
            All invoices
          </Button>
        }
      />

      <div className="mt-6">
        <VerifyForm defaultValue={raw} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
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
              <p className="font-mono text-sm text-muted-foreground">{parsed.number}</p>
            </div>
          </div>

          <div className="mt-6">
            {check(
              verdict.nonceOk,
              "Code belongs to this invoice",
              "The nonce matches this invoice's identifier, and no other's.",
            )}
            {check(
              verdict.signatureOk,
              "Signature",
              "The number, total and issue date carry a valid HMAC from this deployment.",
            )}
            {check(
              statusOk,
              "Status",
              row ? `The stored invoice is "${row.status}".` : "No invoice with this number exists.",
            )}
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
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Compare the total above with the paper: the signature proves the code, not the printed
            amount.
          </p>
        </div>
      </div>
    </AdminPage>
  );
}

/**
 * A plain GET form: a USB barcode scanner is a keyboard that types the code
 * and presses Enter, so no client JavaScript is needed.
 */
function VerifyForm({ defaultValue }: { defaultValue?: string }) {
  return (
    <form method="get" action="/admin/invoices/verify" className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
      <label className="grid min-w-0 flex-1 gap-1.5 text-xs font-medium">
        Invoice code
        <input
          name="code"
          defaultValue={defaultValue}
          placeholder="ZA-2026-000042-K7Q2M9P3H8-A1B2C3D4E5"
          spellCheck={false}
          autoComplete="off"
          className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 font-mono text-sm outline-none focus-visible:border-ring"
        />
      </label>
      <Button type="submit" size="sm">Verify</Button>
    </form>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";

import { redirect } from "next/navigation";
import { currentStaffSession } from "@/lib/auth/staff-session";

import { AdminEmptyState, AdminHeader, AdminPage } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateFr, formatMillimes } from "@/lib/invoices/format";
import { listInvoicesForAdmin } from "@/lib/invoices/data";
import { barcodeTokenFor, invoiceVerifySecret } from "@/lib/invoices/verify";
import { tunisDateIso } from "@/lib/invoices/format";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.invoices.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/invoices — every numbered invoice, newest first.
 *
 * The verification link per row is built exactly like the QR on the PDF
 * (same `sealQuery`, same HMAC), so an operator can check a document from the
 * console without a phone. The signature is computed here, at click time, from
 * the stored invoice fields and the server secret: it proves the same thing
 * as scanning the paper.
 */
export default async function AdminInvoicesPage() {
  // The layout redirects too, but a streamed response has already flushed this
  // page by then (measured: the RSC payload arrived on a 200). Gating here is
  // what keeps invoice data out of an unauthenticated response.
  if (!(await currentStaffSession())) redirect("/admin/login");

  const { t } = await getT();
  const rows = await listInvoicesForAdmin();
  const secret = invoiceVerifySecret();

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.invoices.title")}
        description={t("admin.invoices.description")}
      />

      <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
        {rows.length === 0 ? (
          <AdminEmptyState>{t("admin.invoices.empty")}</AdminEmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("admin.invoices.colNumber")}</TableHead>
                <TableHead>{t("admin.invoices.colAccount")}</TableHead>
                <TableHead>{t("admin.invoices.colIssued")}</TableHead>
                <TableHead className="text-right">{t("admin.invoices.colTotal")}</TableHead>
                <TableHead>{t("admin.invoices.colPdf")}</TableHead>
                <TableHead className="pr-4 text-right">{t("admin.invoices.colVerify")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const href = secret
                  ? `/admin/invoices/verify?code=${encodeURIComponent(
                      barcodeTokenFor(secret, {
                        id: row.id,
                        number: row.number,
                        totalMillimes: row.totalMillimes,
                        issuedOn: tunisDateIso(row.issuedAt),
                      }),
                    )}`
                  : `/admin/invoices/verify?n=${encodeURIComponent(row.number)}`;
                return (
                  <TableRow key={row.number}>
                    <TableCell className="pl-4 font-mono text-xs">{row.number}</TableCell>
                    <TableCell>{row.orgName}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateFr(row.issuedAt)}
                    </TableCell>
                    <TableCell className="text-right">{formatMillimes(row.totalMillimes)}</TableCell>
                    <TableCell>
                      {row.hasPdf ? (
                        <Badge variant="secondary">{t("admin.invoices.ready")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("admin.invoices.pending")}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={<Link href={href} />}
                      >
                        <FileText className="size-3.5" />
                        {t("admin.invoices.verify")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </AdminPage>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { AdminEmptyState, AdminHeader, AdminPage, AdminStat } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { searchCustomers } from "@/lib/admin/customers";
import { dateTime } from "@/lib/dashboard/format";
import { getT } from "@/lib/i18n/server";
import { enumLabel } from "@/lib/i18n/enums";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.customers.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/customers — a PERSON, not an account.
 *
 * THE PAGE THAT WAS MISSING. Every other console screen starts at
 * `organizations`, because that is the billing entity. Nothing started at
 * `users`, so "jane@acme.com emailed us" had no route in the product: an
 * operator could see her ORG only if they already knew which one it was, and a
 * person in two orgs was two unrelated rows on two pages.
 *
 * The org column is deliberately inline rather than behind the drill-down —
 * the first thing an operator wants to know is "which account is this", and
 * making them click to find out costs the one thing they do not have when a
 * customer is on the phone.
 */
export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t, locale } = await getT();
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };

  const q = one("q") ?? "";
  const unverified = one("unverified") === "1";
  const noOrg = one("no_org") === "1";
  const page = Math.max(1, Number(one("page") ?? "1") || 1);
  const pageSize = 25;

  const result = await searchCustomers({
    q: q || undefined,
    onlyUnverified: unverified || undefined,
    onlyWithoutOrg: noOrg || undefined,
    page,
    pageSize,
  });

  const totalPages = Math.max(1, Math.ceil(result.total / pageSize));
  const unverifiedOnPage = result.rows.filter((r) => !r.emailVerifiedAt).length;
  const lockedOnPage = result.rows.filter((r) => r.lockedOut).length;

  /** Preserve the active filters across pagination. */
  const withParams = (next: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (unverified) params.set("unverified", "1");
    if (noOrg) params.set("no_org", "1");
    for (const [k, v] of Object.entries(next)) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `/admin/customers?${s}` : "/admin/customers";
  };

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.customers.title")}
        description={t("admin.customers.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label={t("admin.customers.matching")}
          value={result.total}
          hint={q ? t("admin.customers.searchHint", { q }) : t("admin.customers.allPeople")}
        />
        <AdminStat
          label={t("admin.customers.unverified")}
          value={unverifiedOnPage}
          hint={t("admin.customers.unverifiedHint")}
          tone={unverifiedOnPage > 0 ? "warning" : "neutral"}
        />
        <AdminStat
          label={t("admin.customers.lockedOut")}
          value={lockedOnPage}
          hint={t("admin.customers.lockedOutHint")}
          tone={lockedOnPage > 0 ? "danger" : "neutral"}
        />
      </dl>

      {/* A GET form, so a search is a URL: shareable, bookmarkable, and
          back-button friendly. Same idiom as the org roster. */}
      <form className="mt-6 flex flex-wrap items-center gap-2" method="get">
        <Input
          name="q"
          defaultValue={q}
          placeholder={t("admin.customers.searchPlaceholder")}
          className="h-9 w-64"
          aria-label={t("admin.customers.searchAria")}
        />
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            name="unverified"
            value="1"
            defaultChecked={unverified}
            className="size-3.5 accent-foreground"
          />
          {t("admin.customers.unverifiedOnly")}
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            name="no_org"
            value="1"
            defaultChecked={noOrg}
            className="size-3.5 accent-foreground"
          />
          {t("admin.customers.noOrg")}
        </label>
        <Button type="submit" size="sm" variant="outline">
          {t("admin.customers.filter")}
        </Button>
        {q || unverified || noOrg ? (
          <Link href="/admin/customers" className="text-xs text-muted-foreground underline">
            {t("admin.customers.clear")}
          </Link>
        ) : null}
      </form>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
        {result.rows.length === 0 ? (
          <AdminEmptyState>
            {q || unverified || noOrg
              ? t("admin.customers.emptyFiltered")
              : t("admin.customers.empty")}
          </AdminEmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("admin.customers.colPerson")}</TableHead>
                <TableHead>{t("admin.customers.colVerified")}</TableHead>
                <TableHead>{t("admin.customers.colOrgs")}</TableHead>
                <TableHead>{t("admin.customers.colJoined")}</TableHead>
                <TableHead className="pr-4 text-right">{t("admin.customers.colOpen")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((c) => (
                <TableRow key={c.userId}>
                  <TableCell className="pl-4">
                    <Link
                      href={`/admin/customers/${c.userId}`}
                      className="font-medium hover:underline"
                    >
                      {c.name ?? c.email}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{c.email}</span>
                    {c.isStaff || c.lockedOut ? (
                      <span className="mt-1 flex gap-1">
                        {c.isStaff ? (
                          <Badge variant="outline" className="text-[10px]">
                            {t("admin.customers.staff")}
                          </Badge>
                        ) : null}
                        {c.lockedOut ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {t("admin.customers.lockedOutBadge")}
                          </Badge>
                        ) : null}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {c.emailVerifiedAt ? (
                      <Badge variant="secondary">{t("admin.customers.verified")}</Badge>
                    ) : (
                      <Badge variant="outline">{t("admin.customers.unverifiedBadge")}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {c.orgs.length === 0 ? (
                      <span className="text-muted-foreground">{t("admin.customers.none")}</span>
                    ) : (
                      <span className="flex flex-col gap-0.5">
                        {c.orgs.map((o) => (
                          <span key={o.orgId}>
                            <Link
                              href={`/admin/orgs/${o.orgId}`}
                              className="hover:underline"
                            >
                              {o.name}
                            </Link>
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              · {enumLabel(o.role, t)} · {o.planCode ?? t("admin.customers.noPlan")}
                              {o.status !== "active" ? ` · ${enumLabel(o.status, t)}` : ""}
                            </span>
                          </span>
                        ))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {dateTime(c.createdAt, locale)}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <Link
                      href={`/admin/customers/${c.userId}`}
                      className="text-sm underline"
                    >
                      {t("admin.customers.open")}
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {totalPages > 1 ? (
        <nav className="mt-4 flex items-center justify-between" aria-label={t("admin.customers.paginationAria")}>
          <p className="text-xs text-muted-foreground">
            {t("admin.customers.pageOf", {
              page: String(page),
              pages: String(totalPages),
              total: String(result.total),
            })}
          </p>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link className="text-sm underline" href={withParams({ page: String(page - 1) })}>
                {t("admin.customers.previous")}
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link className="text-sm underline" href={withParams({ page: String(page + 1) })}>
                {t("admin.customers.next")}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </AdminPage>
  );
}

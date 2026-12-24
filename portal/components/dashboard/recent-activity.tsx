"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Panel, PanelTable } from "@/components/dashboard/panel";
import type { KeyView, UsageRowView } from "@/lib/api/types";
import { relativeTime } from "@/lib/dashboard/format";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * RecentActivity — the latest gateway calls.
 *
 * Built from the SAME `/api/usage` rows the Usage page tables, so the two
 * views cannot tell different stories about the same call. That is why
 * it takes rows rather than reading its own source.
 *
 * Every call is metered by blended tokens; failures and 429s consume none.
 * The verb names that fact.
 *
 * `keyName` is joined in by the endpoint. The previous version mapped
 * invented key ids through a hardcoded record, which would have rendered
 * "—" for every real row.
 */
export function RecentActivity({
  rows,
  keys,
}: {
  rows: UsageRowView[];
  keys: KeyView[];
}) {
  const t = useT();
  const locale = useLocale();
  const nameFor = React.useMemo(() => {
    const map = new Map(keys.map((k) => [k.id, k.name] as const));
    return (apiKeyId: string | null) =>
      (apiKeyId && map.get(apiKeyId)) ?? null;
  }, [keys]);

  return (
    <Panel
      header={t("shell.activity.title")}
      description={t("shell.activity.description")}
      contentClassName="p-0"
    >
      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground sm:px-6">
          {t("shell.activity.empty")}
        </p>
      ) : (
        <PanelTable>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10 pl-4 sm:pl-6">
                  <span className="sr-only">{t("shell.activity.key")}</span>
                </TableHead>
                <TableHead>{t("shell.activity.call")}</TableHead>
                <TableHead>{t("shell.activity.result")}</TableHead>
                <TableHead className="pr-4 text-right sm:pr-6">{t("shell.activity.time")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const keyName = row.keyName ?? nameFor(row.apiKeyId);
                return (
                  <TableRow key={row.id}>
                    <TableCell className="pl-4 sm:pl-6">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-medium text-muted-foreground">
                        {(keyName ?? "?").slice(0, 2).toUpperCase()}
                      </span>
                    </TableCell>
                    <TableCell className="w-full max-w-0 whitespace-normal">
                      <p className="min-w-0 truncate text-sm">
                        <span className="font-medium">{keyName ?? t("shell.activity.deletedKey")}</span>{" "}
                        <span className="text-muted-foreground">
                          {describe(row, t)}
                        </span>{" "}
                        <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                          {row.route}
                        </code>
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(row.statusCode)} className="h-5">
                        {row.statusCode ?? t("shell.activity.failed")}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-4 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums sm:pr-6">
                      {relativeTime(row.occurredAt, locale)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </PanelTable>
      )}
    </Panel>
  );
}

/** One sentence per row. Only successful calls spend tokens. */
function describe(
  row: UsageRowView,
  t: (key: string) => string,
): string {
  if (row.statusCode === 429) return t("shell.activity.hitLimit");
  if (row.statusCode !== null && row.statusCode >= 400) return t("shell.activity.failedOn");
  if (row.statusCode === null) return t("shell.activity.failedNoStatus");
  return t("shell.activity.spent");
}

function statusVariant(
  status: number | null,
): "secondary" | "destructive" | "outline" {
  if (status === 200) return "secondary";
  // `null` means LiteLLM reported a failure without naming a code, which
  // is still a failure the customer should see as one.
  if (status === null || status >= 400) return "destructive";
  return "outline";
}
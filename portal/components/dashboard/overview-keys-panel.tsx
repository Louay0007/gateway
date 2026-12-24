"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Panel } from "@/components/dashboard/panel";
import { FirstUseState } from "@/components/dashboard/states";
import type { KeyView } from "@/lib/api/types";
import { relativeTime } from "@/lib/dashboard/format";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * OverviewKeysPanel — the overview's half of the "keys + activity" row.
 *
 * Reads the same `/api/keys` payload the keys page renders, so the two can
 * never disagree about how many keys exist or when one was last used.
 *
 * The first-use state is distinct from "no results": an account with zero
 * keys has not filtered anything out — it has not started — and the useful
 * response is the create action, not an apology for an empty list.
 */
export function OverviewKeysPanel({
  keys,
  planName,
  maxKeys,
}: {
  keys: KeyView[];
  planName: string;
  maxKeys: number;
}) {
  const t = useT();
  const locale = useLocale();
  const usedPct = maxKeys > 0 ? Math.min(100, Math.round((keys.length / maxKeys) * 100)) : 0;

  return (
    <Panel
      header={t("shell.keys.title")}
      description={t("shell.keys.description", {
        count: String(keys.length),
        max: String(maxKeys),
        plan: planName,
      })}
      action={
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/dashboard/keys" />}
        >
          {t("shell.keys.manage")}
          <ArrowUpRight />
        </Button>
      }
      contentClassName="flex flex-col gap-5 px-5 py-5 sm:px-6"
    >
        {keys.length > 0 ? (
          <Progress
            value={usedPct}
            aria-label={t("shell.keys.aria", { percent: String(usedPct) })}
            size="sm"
          />
        ) : null}

        {keys.length === 0 ? (
          <FirstUseState
            className="border-0 py-6"
            title={t("shell.keys.emptyTitle")}
            body={t("shell.keys.emptyBody")}
            action={
              <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
                {t("shell.keys.create")}
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-col gap-4">
            {keys.map((key) => (
              <li
                key={key.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{key.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {key.keyPrefix}…
                  </p>
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                  {(key.models ?? []).length > 0 ? (
                    <Badge
                      variant="outline"
                      className="h-auto max-w-full py-0.5 whitespace-normal"
                    >
                      {key.models!.join(", ")}
                    </Badge>
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {relativeTime(key.lastUsedAt, locale)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

    </Panel>
  );
}
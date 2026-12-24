import * as React from "react";
import { cn } from "@/lib/utils";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Panel — the dashboard's one information surface.
 *
 * Seven panels used to spell out their own `Card` + `CardHeader` +
 * `CardContent` padding, so the same panel was 16px on one page and 12px
 * on another and dark-mode borders drifted with them. Everything that
 * *reads* (chart, table, keys, plan, invoices) composes `Panel`; callouts
 * that *decide* stay on `Banner` / `StatusStrip`.
 */
export function Panel({
  className,
  header,
  action,
  description,
  children,
  footer,
  contentClassName = "px-5 py-5 sm:px-6",
  ...props
}: React.ComponentProps<typeof Card> & {
  header?: React.ReactNode;
  action?: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  contentClassName?: string;
}) {
  return (
    <Card className={cn("gap-0 p-0", className)} {...props}>
      {header || action || description ? (
        <CardHeader className="border-b px-5 py-4 [.border-b]:pb-4 sm:px-6">
          {header ? (
            <CardTitle>
              <h2>{header}</h2>
            </CardTitle>
          ) : null}
          {description ? <CardDescription>{description}</CardDescription> : null}
          {action ? <CardAction className="sm:self-center">{action}</CardAction> : null}
        </CardHeader>
      ) : null}
      <CardContent className={cn("px-0", contentClassName)}>{children}</CardContent>
      {footer ? (
        <CardFooter className="border-t bg-muted/40 px-5 py-3 sm:px-6">
          {footer}
        </CardFooter>
      ) : null}
    </Card>
  );
}

/**
 * PanelTable — a Panel whose body is a full-bleed table.
 *
 * Tables carry no horizontal padding: the rows must reach the panel edge
 * so the hover band and the header rule span the whole surface. The body
 * wraps in `overflow-x-auto` so a 7-column ledger scrolls inside the panel
 * instead of pushing the page wide.
 */
export function PanelTable({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="panel-table"
      className={cn("overflow-x-auto [&_table]:w-full", className)}
      {...props}
    >
      {children}
    </div>
  );
}

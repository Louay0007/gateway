"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * System message — one in-transcript notice, not a chat bubble.
 *
 * WHY IT IS NOT A MESSAGE. A refusal, a truncation or a "you are offline"
 * is the PRODUCT talking, not the model. Drawing it as an assistant turn
 * would put words in the model's mouth — and a paywall that looked like an
 * answer is exactly the confusion this must not create.
 *
 * SO THE COLOUR IS A FILL, NEVER INK. `text-destructive` / `text-warning`
 * on their own 6–10% tint measure 2.4–3.0:1 at 12–13px — under the 4.5:1
 * floor for small text. The icon keeps the status hue, the sentence is
 * `text-foreground`. This is the same rule as
 * components/chat/share-control.tsx and components/chat/preview-frame.tsx.
 *
 * `action` is a real link or a real button, never a bare label: the point of
 * surfacing a refusal inline is that the way out is one click away, beside
 * the sentence that explained it.
 */

export type SystemMessageVariant = "info" | "warning" | "error";

const VARIANT: Record<
  SystemMessageVariant,
  {
    icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    iconClass: string;
    surface: string;
  }
> = {
  info: {
    icon: Info,
    iconClass: "text-muted-foreground",
    surface: "border-border bg-muted/40",
  },
  warning: {
    icon: AlertTriangle,
    iconClass: "text-warning",
    surface: "border-warning/30 bg-warning/[0.07]",
  },
  error: {
    icon: AlertCircle,
    iconClass: "text-destructive",
    surface: "border-destructive/30 bg-destructive/[0.05]",
  },
};

export function SystemMessage({
  variant = "info",
  title,
  children,
  action,
  icon,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  variant?: SystemMessageVariant;
  /** A short bold line; omit and pass only `children` for a one-liner. */
  title?: string;
  /** The control that makes the notice actionable. */
  action?:
    | { kind: "link"; href: string; label: string }
    | { kind: "button"; onClick: () => void; label: string };
  /** Override the default variant glyph. */
  icon?: React.ReactNode;
}) {
  const v = VARIANT[variant];
  const Icon = v.icon;

  return (
    <div
      data-slot="system-message"
      data-variant={variant}
      // `role="alert"` is set by the caller where the message is NEW; as a
      // standing banner it must not re-announce on every render. The caller
      // passes the role in `props` when it wants one.
      //
      // A ROW AT EVERY WIDTH. The icon + sentence stay together on a phone;
      // only the action moves — beneath the sentence when the line is too
      // narrow for three columns, beside it when there is room. A column
      // layout put the icon alone on its own line, which reads as a stray
      // glyph rather than a status.
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3.5",
        v.surface,
        className,
      )}
      {...props}
    >
      <span className="mt-0.5 shrink-0" aria-hidden>
        {icon ?? <Icon className={cn("size-4", v.iconClass)} />}
      </span>

      <div className="min-w-0 flex-1">
        {title ? (
          <p className="text-[13.5px] font-medium text-foreground">{title}</p>
        ) : null}
        {children ? (
          <p
            className={cn(
              "text-[13px] leading-relaxed text-foreground/85",
              title && "mt-1",
            )}
          >
            {children}
          </p>
        ) : null}
        {/* On a phone the action follows the sentence in the text column,
            so it never floats in a third column of its own. */}
        {action ? (
          <div className="mt-2.5 sm:hidden">
            <ActionButton action={action} />
          </div>
        ) : null}
      </div>

      {action ? (
        <div className="hidden shrink-0 self-center sm:block">
          <ActionButton action={action} />
        </div>
      ) : null}
    </div>
  );
}

function ActionButton({
  action,
}: {
  action:
    | { kind: "link"; href: string; label: string }
    | { kind: "button"; onClick: () => void; label: string };
}) {
  return action.kind === "link" ? (
    action.href.startsWith("http") ? (
      <Button
        size="sm"
        nativeButton={false}
        render={<a href={action.href} target="_blank" rel="noopener noreferrer" />}
      >
        {action.label}
      </Button>
    ) : (
      <Button size="sm" nativeButton={false} render={<Link href={action.href} />}>
        {action.label}
      </Button>
    )
  ) : (
    <Button size="sm" onClick={action.onClick}>
      {action.label}
    </Button>
  );
}

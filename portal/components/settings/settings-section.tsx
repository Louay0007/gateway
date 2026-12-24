import type { ReactNode } from "react";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * SettingsSection / SettingsRow / SettingsFooter — the settings page's one
 * layout grammar.
 *
 * THE SHAPE is the console-settings shape: a label rail on the left states
 * the SETTING, a control column on the right holds the CONTROL and its
 * explanation, and a hairline separates rows. The rail is `minmax(0,13rem)`
 * and the control column takes the rest, so the label and its field stay
 * within a readable measure at every width and at 375px the rail collapses
 * above the control instead of squeezing it.
 *
 * A row is a `<div>`, not a `<form>`: these cards mix a form (name), a
 * button (upload picture) and a read-only fact (email) in one list, and a
 * form element cannot legally nest a dialog trigger. Each row that writes
 * gets its own submit in the footer.
 *
 * ACCESSIBILITY. `aria-labelledby` on the section points at its own heading,
 * so a screen reader announces "Profile, region" rather than an unlabelled
 * group of inputs; each control still carries its own `<label for>`, which
 * this component does not replace.
 */
export function SettingsSection({
  id,
  title,
  description,
  action,
  tone = "default",
  children,
  footer,
  className,
}: {
  /** Anchor target and the id prefix for the controls inside. */
  id?: string;
  title: string;
  description?: ReactNode;
  /** A single control that IS the section, beside the title. */
  action?: ReactNode;
  /** `danger` recolours the title and the border. */
  tone?: "default" | "danger";
  children?: ReactNode;
  /** The one row of actions at the foot: save, reset, or a single risky verb. */
  footer?: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-heading` : undefined;

  return (
    // `@container`: rows split into two columns by the room the CARD has, not
    // the viewport, which also holds the app sidebar and the section nav.
    <section id={id} aria-labelledby={headingId} className={cn("@container", className)}>
      <Card
        className={cn(
          "gap-0 py-0 [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]",
          tone === "danger" && "ring-destructive/30",
        )}
      >
        <CardHeader className="py-5">
          <CardTitle>
            <h2 id={headingId} className={cn(tone === "danger" && "text-destructive")}>
              {title}
            </h2>
          </CardTitle>
          {description ? (
            <CardDescription className="max-w-prose text-pretty">{description}</CardDescription>
          ) : null}
          {action ? <CardAction className="mt-3 sm:mt-0 sm:self-center">{action}</CardAction> : null}
        </CardHeader>

        {children ? <CardContent className="border-t px-0">{children}</CardContent> : null}

        {footer ? (
          <CardFooter className="min-h-14 flex-wrap justify-between gap-3 py-3">
            {footer}
          </CardFooter>
        ) : null}
      </Card>
    </section>
  );
}

/**
 * An input with a unit or a button inside its right edge.
 */
export function AffixInput({
  affix,
  className,
  inputClassName,
  ...props
}: React.ComponentProps<typeof Input> & { affix: ReactNode; inputClassName?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Input {...props} className={cn("pr-10", inputClassName)} />
      <span className="absolute inset-y-0 right-1 flex min-w-8 items-center justify-center text-xs text-muted-foreground">
        {affix}
      </span>
    </div>
  );
}

/**
 * One setting. The rail states the setting; the column holds the control.
 *
 * `align="start"` when the control is taller than its label (a textarea, an
 * avatar block) so the label sits on the control's first line rather than
 * floating in its vertical middle.
 *
 * THE RAIL LABEL IS THE CONTROL'S LABEL when `htmlFor` is given — a real
 * `<label for>` pointing at the input, so a click on "Name" focuses the name
 * field and a screen reader announces the pairing. Without an `htmlFor` there
 * is no single control to point at (an avatar block, a two-button row), and
 * the element becomes a plain `<div>`: a `<label>` with no target is a
 * promise to assistive tech that the markup does not keep.
 */
export function SettingsRow({
  label,
  htmlFor,
  hint,
  children,
  align = "center",
  className,
}: {
  label: ReactNode;
  /** Must match the control's `id` where one exists. */
  htmlFor?: string;
  /** One sentence under the control. Not a paragraph. */
  hint?: ReactNode;
  children: ReactNode;
  align?: "center" | "start";
  className?: string;
}) {
  const Rail = htmlFor ? "label" : "div";
  return (
    <div
      className={cn(
        "grid gap-x-6 gap-y-2 border-b border-border px-5 py-5 last:border-b-0 @lg:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:px-6",
        align === "start" ? "@lg:items-start" : "@lg:items-center",
        className,
      )}
    >
      <Rail
        {...(htmlFor ? { htmlFor } : {})}
        className={cn(
          "text-sm leading-snug font-medium text-foreground",
          htmlFor ? "cursor-pointer" : "",
          align === "start" ? "@lg:pt-1.5" : "",
        )}
      >
        {label}
      </Rail>
      <div className="grid min-w-0 gap-2">
        {children}
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A switch row — label and explanation on the left, the control hard right.
 *
 * NOT a `SettingsRow` with a switch in the control column: a toggle is read
 * as one line ("Email me at these thresholds — on"), and pushing the switch
 * to a second visual column puts 600px of dead space between the sentence
 * and the thing that answers it. This is the one row shape in the page where
 * the label and control belong on the same line.
 *
 * The whole row is the click target via `htmlFor`, and the description is
 * `aria-describedby`, so a screen reader reads the consequence with the
 * state rather than the label alone.
 */
export function SettingsToggleRow({
  id,
  label,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-6 border-b border-border px-5 py-4 last:border-b-0 sm:px-6",
        // One dim for the whole row, matching `SettingsRow`'s disabled
        // treatment. Dimming only the label left a disabled row whose
        // description still looked live — two controls on the same card
        // signalling "off" in two different ways.
        disabled ? "opacity-60" : "",
      )}
    >
      <div className="grid min-w-0 gap-1">
        <label
          htmlFor={id}
          className={cn(
            "text-sm leading-snug font-medium text-foreground",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          {label}
        </label>
        {description ? (
          <p
            id={`${id}-description`}
            className="max-w-2xl text-xs leading-relaxed text-muted-foreground"
          >
            {description}
          </p>
        ) : null}
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        aria-describedby={description ? `${id}-description` : undefined}
        className="mt-0.5 shrink-0"
      />
    </div>
  );
}

/**
 * The footer's right-hand side: the state of the form, then its action.
 *
 * The left slot exists so the page can say what will happen ("Saved 2 minutes
 * ago", "2 keys will be revoked") beside the button that does it. A save
 * button with no state beside it cannot answer "did that work", which is the
 * question a settings page exists to answer. The status is a polite live
 * region so a save that succeeds is announced as well as shown.
 */
export function SettingsFooter({
  status,
  children,
}: {
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="min-w-0 text-xs text-muted-foreground" aria-live="polite">
        {status}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </>
  );
}

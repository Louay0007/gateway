import type { ReactNode } from "react";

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
  icon,
  title,
  description,
  tone = "default",
  children,
  footer,
  className,
}: {
  /** Anchor target and the id prefix for the controls inside. */
  id?: string;
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** `danger` recolours the title and icon and raises the border. */
  tone?: "default" | "danger";
  children: ReactNode;
  /** The one row of actions at the foot: save, reset, or a single risky verb. */
  footer?: ReactNode;
  className?: string;
}) {
  const danger = tone === "danger";
  const headingId = id ? `${id}-heading` : undefined;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        // `overflow-hidden` + a footer with its own background is what makes
        // the action bar read as part of the card, matching CardFooter.
        "overflow-hidden rounded-xl bg-card text-sm text-card-foreground ring-1",
        danger ? "ring-destructive/30" : "ring-foreground/10",
        className,
      )}
    >
      <header className="flex items-start gap-3 px-5 pt-5 pb-4 sm:px-6">
        {icon ? (
          <span
            className={cn(
              "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
              danger ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground",
            )}
            aria-hidden
          >
            {icon}
          </span>
        ) : null}
        <div className="grid min-w-0 gap-1">
          <h3
            id={headingId}
            className={cn(
              "text-base leading-snug font-medium",
              danger ? "text-destructive" : "text-foreground",
            )}
          >
            {title}
          </h3>
          {description ? (
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
      </header>

      <div className="grid border-t border-border">{children}</div>

      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-5 py-3.5 sm:px-6">
          {footer}
        </div>
      ) : null}
    </section>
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
        "grid gap-x-8 gap-y-2 border-b border-border px-5 py-5 last:border-b-0 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:px-6",
        align === "start" ? "sm:items-start" : "sm:items-center",
        className,
      )}
    >
      <Rail
        {...(htmlFor ? { htmlFor } : {})}
        className={cn(
          "text-sm leading-snug font-medium text-foreground",
          htmlFor ? "cursor-pointer" : "",
          align === "start" ? "sm:pt-1.5" : "",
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

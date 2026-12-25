"use client";

import { localize } from "@/lib/i18n/messages";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * AuthField — label + input + error, the only field shape in auth.
 *
 * Native <label>/<input> (no component wrapper): the browser owns focus,
 * autofill, and password-manager behaviour. `aria-invalid` +
 * `aria-describedby` wire the server-returned error to the input so
 * screen readers announce it. `autoComplete` values follow the WHATWG
 * tokens so managers offer the right credential.
 *
 * Pro polish (ui-ux-pro-max rulebook):
 * - 16px text kills iOS auto-zoom-on-focus (the #1 mobile auth annoyance).
 * - h-11 (44px) meets the 44px touch minimum; the error reserves no space
 *   but `aria-live` announces it the moment the server responds.
 * - Focus ring is always visible (never `outline-none` without a
 *   replacement): border + soft ring in the theme's ring token.
 * - `aria-live="polite"` on the error: with useActionState the message
 *   arrives without a page load, so it must assertively announce.
 *
 * Reveal toggle (type="password" only):
 * - `type="button"` — never submits the form (the #1 toggle bug).
 * - `onMouseDown={preventDefault}` — clicking the icon keeps the caret
 *   in the input, so reveal mid-typing never interrupts typing.
 * - Full 44px-wide hit area, `aria-label` + `aria-pressed` so screen
 *   readers announce state ("Show password", pressed), lucide Eye/EyeOff.
 * - The input gets `pr-11` so text never slides under the icon.
 */
export function AuthField({
  id,
  name,
  label,
  type,
  autoComplete,
  error,
  defaultValue,
  describedBy,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  type: string;
  autoComplete: string;
  error?: string;
  defaultValue?: string;
  describedBy?: string;
  onChange?: (value: string) => void;
}) {
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={isPassword && revealed ? "text" : type}
          autoComplete={autoComplete}
          required
          defaultValue={defaultValue}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={[describedBy, errorId].filter(Boolean).join(" ") || undefined}
          className={cn(
            // `bg-background`, NOT `bg-white`. This field is inside AuthShell,
            // which pins a white canvas — but the same AuthField is reused on
            // billing and checkout pages that follow the theme. A hardcoded
            // `bg-white` there left a white box under near-white text in dark
            // mode: the grey-on-grey this replaced. The token matches whatever
            // surface the shell actually drew.
            "h-11 w-full rounded-lg border bg-background text-base text-foreground outline-none  ",
            "placeholder:text-muted-foreground transition-colors duration-150",
            "focus:border-foreground focus:ring-2 focus:ring-foreground/10 dark:focus:border-border dark:focus:ring-border/10",
            isPassword ? "pr-11 pl-3.5" : "px-3.5",
            error ? "border-destructive/50" : "border-border",
          )}
        />
        {isPassword ? (
          // An overlay INSIDE the field's rounded edge: full input height,
          // no border, right radius matching the input.
          <Button
            type="button"
            variant="ghost"
            onClick={() => setRevealed((v) => !v)}
            onMouseDown={(e) => e.preventDefault()}
            aria-label={revealed ? t("auth.field.hidePassword") : t("auth.field.showPassword")}
            aria-pressed={revealed}
            className="absolute inset-y-0 right-0 h-auto w-11 rounded-l-none rounded-r-lg border-0 px-0 text-muted-foreground"
          >
            {revealed ? (
              <EyeOff className="size-4.5" aria-hidden />
            ) : (
              <Eye className="size-4.5" aria-hidden />
            )}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" aria-live="polite" className="mt-1.5 text-sm text-destructive">
          {typeof error === "string" ? localize(error) : error}
        </p>
      ) : null}
    </div>
  );
}

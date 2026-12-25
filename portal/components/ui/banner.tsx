"use client";

import { useT } from "@/lib/i18n/client";
import { type HTMLAttributes, useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "cn";

type BannerVariant = "rainbow" | "normal";

/**
 * Height of the strip, read by the page that sits under the fixed header.
 *
 * The banner lives inside the fixed <nav>, so it does not push content down
 * by itself. Publishing the height as a custom property lets the landing
 * hero add exactly the strip's height to its own top padding, and shrink it
 * back to zero the moment the visitor dismisses the banner — no second
 * source of truth for "how tall is the header today".
 */
const BANNER_HEIGHT_VAR = "--zaino-banner-h";

export function Banner({
  id,
  xColor,
  variant = "normal",
  height = "3rem",
  rainbowColors = [
    "rgba(0,149,255,0.56)",
    "rgba(231,77,255,0.77)",
    "rgba(255,0,0,0.73)",
    "rgba(131,255,166,0.66)",
  ],
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  /** @defaultValue 3rem */
  height?: string;
  xColor?: string;
  /** @defaultValue 'normal' */
  variant?: BannerVariant;
  /** For the rainbow variant only, customise the colours. */
  rainbowColors?: string[];
}) {
  const t = useT();
  const [open, setOpen] = useState(true);
  const globalKey = id ? `zaino-banner-${id}` : null;

  useEffect(() => {
    if (globalKey && localStorage.getItem(globalKey) === "true") setOpen(false);
  }, [globalKey]);

  useEffect(() => {
    document.documentElement.style.setProperty(BANNER_HEIGHT_VAR, open ? height : "0px");
    return () => {
      document.documentElement.style.removeProperty(BANNER_HEIGHT_VAR);
    };
  }, [open, height]);

  if (!open) return null;

  return (
    <div
      id={id}
      {...props}
      className={cn(
        "relative flex flex-row items-center justify-center overflow-hidden px-4 text-center text-sm font-medium",
        variant === "normal" && "bg-muted text-foreground",
        variant === "rainbow" && "bg-transparent",
        props.className,
      )}
      style={{ height, ...props.style }}
    >
      {/* Decorative wash first, so the copy and the close button paint over
          it. The band is masked on two axes (see `flow`), which is what turns
          a repeating gradient into a lit wave instead of a striped bar. */}
      {variant === "rainbow" ? flow({ colors: rainbowColors }) : null}
      <span className="relative z-10">{props.children}</span>
      {id ? (
        <button
          type="button"
          aria-label={t("ui.closeBanner")}
          onClick={() => {
            setOpen(false);
            if (globalKey) localStorage.setItem(globalKey, "true");
          }}
          className="absolute end-2 top-1/2 z-10 inline-flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-current/55 transition-colors hover:bg-current/8 md:end-20"
        >
          <X color={xColor} />
        </button>
      ) : null}
    </div>
  );
}

/*
 * The wash is masked twice and intersected, the way the reference banner
 * does it: horizontally by an ellipse centred on the strip (so the wave
 * glows brightest behind the copy and dissolves before the edges), and
 * vertically by a band that keeps it to the middle third — a wave crossing
 * the strip rather than a filled rectangle.
 */
const maskImage =
  "radial-gradient(ellipse 60% 130% at 50% 50%, white, transparent 74%), linear-gradient(to bottom, transparent, white 26%, white 74%, transparent)";

function flow({ colors }: { colors: string[] }) {
  return (
    <div
      data-banner-flow=""
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={
        {
          maskImage,
          maskComposite: "intersect",
          animation: "banner-flow 20s linear infinite",
          backgroundImage: `repeating-linear-gradient(70deg, ${[...colors, colors[0]].map((color, i) => `${color} ${(i * 50) / colors.length}%`).join(", ")})`,
          backgroundSize: "200% 100%",
          filter: "saturate(1.4)",
        } as object
      }
    />
  );
}
